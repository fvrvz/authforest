import { and, eq, sql } from "drizzle-orm";
import { db } from "void/db";
import { env } from "void/env";
import {
  organizationClients,
  organizationMembershipRoles,
  organizationMemberships,
  organizationRoles,
  organizations,
  roles,
  userRoles,
  users,
} from "@schema";
import {
  InvalidOidcAccessTokenError,
  verifyHs256Jwt,
  verifyOidcAccessToken,
  verifyRs256Jwt,
} from "#server/crypto";
import { getUiSession, isAccessTokenRevoked } from "#server/auth-state";

export interface AuthenticatedPrincipal {
  readonly userId: string;
  readonly username: string;
  readonly email: string;
  readonly emailVerified: boolean;
  readonly firstName: string;
  readonly lastName: string;
  readonly avatarUrl: string | null;
  readonly roles: ReadonlyArray<string>;
  readonly jti: string;
  readonly organizationId?: string;
  readonly isPlatformAdmin?: boolean;
  readonly updatedAt?: string;
}

export function resolveIssuer(reqUrl: string): string {
  const origin = new URL(reqUrl).origin;
  if (env.OIDC_ISSUER !== "http://localhost:8080") {
    return env.OIDC_ISSUER.replace(/\/+$/, "");
  }
  return origin.replace(/\/+$/, "");
}

export async function getUserWithRolesById(userId: string) {
  const user = await db.select().from(users).where(eq(users.id, userId)).get();
  if (!user) {
    return null;
  }
  const roleRows = await db
    .select({ name: roles.name })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, user.id));
  return {
    user,
    roles: roleRows.map((r) => r.name),
  };
}

export async function getUserByIdentifier(identifier: string) {
  const trimmed = identifier.trim();
  const byUsername = await db.select().from(users).where(eq(users.username, trimmed)).get();
  return byUsername ?? (await db.select().from(users).where(eq(users.email, trimmed)).get());
}

export async function getUserWithRolesByIdentifier(identifier: string) {
  const user = await getUserByIdentifier(identifier);
  if (!user) {
    return null;
  }
  const roleRows = await db
    .select({ name: roles.name })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, user.id));
  return {
    user,
    roles: roleRows.map((r) => r.name),
  };
}

export function buildOidcClaims(user: typeof users.$inferSelect, roleNames: ReadonlyArray<string>) {
  const fullName = `${user.firstName} ${user.lastName}`.trim() || user.username;
  return {
    sub: user.id,
    name: fullName,
    given_name: user.firstName || undefined,
    family_name: user.lastName || undefined,
    preferred_username: user.username,
    email: user.email,
    email_verified: user.emailVerified,
    picture: user.avatarUrl || undefined,
    roles: [...roleNames],
  };
}

export function readCookie(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) {
    return undefined;
  }
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) {
      continue;
    }
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return undefined;
}

export async function authenticateBearer(request: Request): Promise<AuthenticatedPrincipal | null> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    return null;
  }

  let payload;
  const issuer = resolveIssuer(request.url);
  try {
    payload = await verifyRs256Jwt(token, issuer);
  } catch {
    try {
      payload = await verifyHs256Jwt(token, issuer);
    } catch {
      return null;
    }
  }

  const jti = typeof payload.jti === "string" ? payload.jti : "";
  if (jti) {
    if (await isAccessTokenRevoked(jti)) {
      return null;
    }
  }

  const sub = typeof payload.sub === "string" ? payload.sub : "";
  if (!sub) {
    return null;
  }

  const found = (await getUserWithRolesById(sub)) ?? (await getUserWithRolesByIdentifier(sub));
  if (!found) {
    return null;
  }

  return {
    userId: found.user.id,
    username: found.user.username,
    email: found.user.email,
    emailVerified: found.user.emailVerified,
    firstName: found.user.firstName,
    lastName: found.user.lastName,
    avatarUrl: found.user.avatarUrl,
    roles: found.roles,
    jti,
  };
}

export interface OidcAuthenticatedPrincipal {
  readonly principal: AuthenticatedPrincipal;
  readonly scopes: ReadonlySet<string>;
}

export async function authenticateOidcBearer(
  request: Request,
): Promise<OidcAuthenticatedPrincipal | null> {
  const match = /^Bearer ([^\s]+)$/i.exec(request.headers.get("authorization") ?? "");
  const token = match?.[1];
  if (!token || token.length > 8_192) return null;

  let payload;
  try {
    payload = await verifyOidcAccessToken(token, resolveIssuer(request.url));
  } catch (error) {
    if (error instanceof InvalidOidcAccessTokenError) {
      return null;
    }
    throw error;
  }

  if (
    typeof payload.jti !== "string" ||
    typeof payload.sub !== "string" ||
    typeof payload.scope !== "string" ||
    typeof payload.client_id !== "string" ||
    typeof payload.org_id !== "string" ||
    (await isAccessTokenRevoked(payload.jti))
  ) {
    return null;
  }

  const rows = await db
    .select({
      user: users,
      roleName: organizationRoles.name,
      isPlatformAdmin: sql<number>`EXISTS (
        SELECT 1 FROM platform_admins WHERE platform_admins.user_id = users.id
      )`,
    })
    .from(users)
    .innerJoin(
      organizationMemberships,
      and(
        eq(organizationMemberships.userId, users.id),
        eq(organizationMemberships.organizationId, payload.org_id),
        eq(organizationMemberships.status, "active"),
      ),
    )
    .innerJoin(
      organizationClients,
      and(
        eq(organizationClients.organizationId, organizationMemberships.organizationId),
        eq(organizationClients.clientId, payload.client_id),
      ),
    )
    .innerJoin(
      organizations,
      and(
        eq(organizations.id, organizationMemberships.organizationId),
        eq(organizations.status, "active"),
      ),
    )
    .leftJoin(
      organizationMembershipRoles,
      and(
        eq(organizationMembershipRoles.membershipId, organizationMemberships.id),
        eq(organizationMembershipRoles.organizationId, organizationMemberships.organizationId),
      ),
    )
    .leftJoin(
      organizationRoles,
      and(
        eq(organizationRoles.id, organizationMembershipRoles.roleId),
        eq(organizationRoles.organizationId, organizationMembershipRoles.organizationId),
      ),
    )
    .where(eq(users.id, payload.sub));
  const first = rows[0];
  if (!first) {
    return null;
  }

  return {
    principal: {
      userId: first.user.id,
      username: first.user.username,
      email: first.user.email,
      emailVerified: first.user.emailVerified,
      firstName: first.user.firstName,
      lastName: first.user.lastName,
      avatarUrl: first.user.avatarUrl,
      roles: rows.flatMap((row) => (row.roleName ? [row.roleName] : [])),
      jti: payload.jti,
      organizationId: payload.org_id,
      isPlatformAdmin: first.isPlatformAdmin === 1,
      updatedAt: first.user.updatedAt,
    },
    scopes: new Set(payload.scope.split(/\s+/).filter(Boolean)),
  };
}

export async function authenticateSessionOrBearer(
  request: Request,
): Promise<AuthenticatedPrincipal | null> {
  const bearer = await authenticateBearer(request);
  if (bearer) {
    return bearer;
  }
  const sessionId = readCookie(request.headers.get("cookie") ?? undefined, "af_session");
  if (!sessionId) {
    return null;
  }
  const session = await getUiSession(sessionId);
  if (!session) {
    return null;
  }
  const found = await getUserWithRolesById(session.userId);
  if (!found) {
    return null;
  }
  return {
    userId: found.user.id,
    username: found.user.username,
    email: found.user.email,
    emailVerified: found.user.emailVerified,
    firstName: found.user.firstName,
    lastName: found.user.lastName,
    avatarUrl: found.user.avatarUrl,
    roles: found.roles,
    jti: "",
  };
}

export function isAdmin(principal: AuthenticatedPrincipal): boolean {
  return principal.isPlatformAdmin ?? principal.roles.includes("admin");
}
