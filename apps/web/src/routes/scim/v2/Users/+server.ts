import { and, eq } from "drizzle-orm";
import { db } from "void/db";
import {
  organizationMembershipRoles,
  organizationMemberships,
  organizationRoles,
  organizations,
  passkeyEnrollments,
  users,
} from "@schema";
import { resolveIssuer } from "#server/auth-helpers";
import {
  generateOpaqueToken,
  hashOpaqueToken,
  PASSKEY_ONLY_PASSWORD_HASH,
} from "#server/crypto";
import { recordAuditEvent } from "#server/services/audit-log";
import { sendInviteEmail } from "#server/services/email";
import {
  authenticateScimRequest,
  scimError,
  scimJson,
  SCIM_LIST_SCHEMA,
  SCIM_USER_SCHEMA,
} from "#server/services/scim-auth";
import type { RequestHandler } from "./$types";

function toScimUser(user: {
  id: string;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  status: string;
}) {
  return {
    schemas: [SCIM_USER_SCHEMA],
    id: user.id,
    userName: user.username,
    name: {
      givenName: user.firstName,
      familyName: user.lastName,
      formatted: `${user.firstName} ${user.lastName}`.trim() || user.username,
    },
    emails: [{ value: user.email, primary: true }],
    active: user.status === "active",
  };
}

export const GET: RequestHandler = async ({ request, url }) => {
  const auth = await authenticateScimRequest(request);
  if (!auth.ok) return auth.response;

  const rawStart = Number(url.searchParams.get("startIndex") ?? "1");
  const rawCount = Number(url.searchParams.get("count") ?? "50");
  const startIndex = Number.isFinite(rawStart) && rawStart >= 1 ? Math.floor(rawStart) : 1;
  const count = Number.isFinite(rawCount) && rawCount >= 1 ? Math.min(Math.floor(rawCount), 100) : 50;

  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      email: users.email,
      firstName: users.firstName,
      lastName: users.lastName,
      status: organizationMemberships.status,
    })
    .from(organizationMemberships)
    .innerJoin(users, eq(users.id, organizationMemberships.userId))
    .where(eq(organizationMemberships.organizationId, auth.organizationId));

  const slice = rows.slice(startIndex - 1, startIndex - 1 + count);
  return scimJson({
    schemas: [SCIM_LIST_SCHEMA],
    totalResults: rows.length,
    startIndex,
    itemsPerPage: slice.length,
    Resources: slice.map(toScimUser),
  });
};

export const POST: RequestHandler = async ({ request, url }) => {
  const auth = await authenticateScimRequest(request);
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return scimError(400, "Request body must be valid JSON.");
  }

  const userName = typeof body.userName === "string" ? body.userName.trim() : "";
  const emails = Array.isArray(body.emails) ? (body.emails as Array<{ value?: unknown }>) : [];
  const primaryEmail =
    typeof emails[0]?.value === "string" ? emails[0].value.trim().toLowerCase() : "";
  const email = primaryEmail || (userName.includes("@") ? userName.toLowerCase() : "");
  const nameObj = (body.name ?? {}) as { givenName?: unknown; familyName?: unknown };
  const firstName = typeof nameObj.givenName === "string" ? nameObj.givenName.trim() : "";
  const lastName = typeof nameObj.familyName === "string" ? nameObj.familyName.trim() : "";

  if (!userName || !email) {
    return scimError(400, "SCIM user requires userName and a primary email.");
  }

  let user = await db.select().from(users).where(eq(users.email, email)).get();
  if (!user) {
    const id = crypto.randomUUID();
    user = await db
      .insert(users)
      .values({
        id,
        username: userName.slice(0, 64),
        email,
        firstName: firstName.slice(0, 100),
        lastName: lastName.slice(0, 100),
        passwordHash: PASSKEY_ONLY_PASSWORD_HASH,
        createdBy: "scim",
        updatedBy: "scim",
      })
      .returning()
      .get();
  }

  const existingMembership = await db
    .select({ id: organizationMemberships.id })
    .from(organizationMemberships)
    .where(
      and(
        eq(organizationMemberships.organizationId, auth.organizationId),
        eq(organizationMemberships.userId, user.id),
      ),
    )
    .get();

  if (!existingMembership) {
    const membershipId = crypto.randomUUID();
    await db
      .insert(organizationMemberships)
      .values({
        id: membershipId,
        organizationId: auth.organizationId,
        userId: user.id,
        status: "active",
        createdBy: "scim",
        joinedAt: new Date().toISOString(),
      })
      .run();

    const userRole = await db
      .select({ id: organizationRoles.id })
      .from(organizationRoles)
      .where(
        and(
          eq(organizationRoles.organizationId, auth.organizationId),
          eq(organizationRoles.name, "user"),
        ),
      )
      .get();
    if (userRole) {
      await db
        .insert(organizationMembershipRoles)
        .values({
          organizationId: auth.organizationId,
          membershipId,
          roleId: userRole.id,
        })
        .onConflictDoNothing()
        .run();
    }
  }

  const shouldInvite = url.searchParams.get("invite") === "1" || body.sendInvite === true;
  let enrollmentUrl: string | undefined;
  if (shouldInvite) {
    const token = generateOpaqueToken();
    const tokenHash = await hashOpaqueToken(token);
    await db
      .insert(passkeyEnrollments)
      .values({
        tokenHash,
        userId: user.id,
        expiresAt: Date.now() + 72 * 60 * 60 * 1000,
      })
      .run();
    const issuer = resolveIssuer(request.url);
    enrollmentUrl = `${issuer}/passkeys/enroll#token=${encodeURIComponent(token)}`;
    const org = await db
      .select({ name: organizations.name })
      .from(organizations)
      .where(eq(organizations.id, auth.organizationId))
      .get();
    await sendInviteEmail({
      to: user.email,
      organizationName: org?.name ?? "AuthForest",
      enrollmentUrl,
    });
  }

  await recordAuditEvent({
    organizationId: auth.organizationId,
    actorId: null,
    action: "user.created",
    resourceType: "user",
    resourceId: user.id,
    metadata: { source: "scim", invited: shouldInvite },
  });

  return scimJson(
    {
      ...toScimUser({
        id: user.id,
        username: user.username,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        status: "active",
      }),
      ...(enrollmentUrl ? { enrollmentUrl } : {}),
    },
    201,
  );
};
