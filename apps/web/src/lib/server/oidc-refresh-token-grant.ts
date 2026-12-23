import { eq } from "drizzle-orm";
import { db } from "void/db";
import { users } from "@schema";
import type { oauthClients } from "@schema";
import { resolveIssuer } from "#server/auth-helpers";
import { generateOpaqueToken } from "#server/crypto";
import {
  findRefreshToken,
  revokeRefreshTokenFamily,
  rotateRefreshToken,
} from "#server/refresh-token-state";
import { getActiveOrganizationMembership } from "#server/tenancy";
import type { TokenRequestFields } from "#server/oidc-token";
import {
  getRefreshLifetimeMs,
  parseAllowedScopes,
  signTokenPair,
  tokenError,
  tokenResponse,
} from "./oidc-token-common";

export async function handleRefreshTokenGrant(
  request: Request,
  fields: TokenRequestFields,
  client: typeof oauthClients.$inferSelect,
  organizationId: string,
): Promise<Response> {
  if (!fields.refreshToken) {
    return tokenError("invalid_request", 400, "refresh_token is required.");
  }

  const stored = await findRefreshToken(fields.refreshToken);
  if (
    !stored ||
    stored.clientId !== client.clientId ||
    !stored.familyId ||
    !stored.familyExpiresAt
  ) {
    return tokenError("invalid_grant", 400, "The refresh token is invalid or expired.");
  }

  const nowMs = Date.now();
  const tokenExpiresAtMs = Date.parse(stored.expiresAt);
  const familyExpiresAtMs = Date.parse(stored.familyExpiresAt);
  const authTimeMs = stored.authTime ? Date.parse(stored.authTime) : Number.NaN;
  if (stored.consumedAt) {
    if (!stored.revokedAt && Number.isFinite(familyExpiresAtMs) && familyExpiresAtMs > nowMs) {
      await revokeRefreshTokenFamily(stored.familyId, nowMs);
    }
    return tokenError("invalid_grant", 400, "The refresh token is invalid or expired.");
  }
  if (
    stored.revokedAt ||
    !Number.isFinite(tokenExpiresAtMs) ||
    tokenExpiresAtMs <= nowMs ||
    !Number.isFinite(familyExpiresAtMs) ||
    familyExpiresAtMs <= nowMs ||
    !Number.isFinite(authTimeMs) ||
    !stored.scope.split(/\s+/).includes("offline_access")
  ) {
    return tokenError("invalid_grant", 400, "The refresh token is invalid or expired.");
  }

  const clientScopes = new Set(client.scopes.split(/\s+/).filter(Boolean));
  const scopes = parseAllowedScopes(fields.scope ?? stored.scope, clientScopes);
  const grantedScopes = new Set(stored.scope.split(/\s+/).filter(Boolean));
  if (!scopes || scopes.some((scope) => !grantedScopes.has(scope))) {
    return tokenError("invalid_scope", 400, "The requested scope exceeds the original grant.");
  }

  const user = await db.select().from(users).where(eq(users.id, stored.userId)).get();
  if (!user) {
    return tokenError("invalid_grant", 400, "The refresh token is invalid or expired.");
  }
  const membership = await getActiveOrganizationMembership(user.id, organizationId);
  if (!membership) {
    await revokeRefreshTokenFamily(stored.familyId, nowMs);
    return tokenError("invalid_grant", 400, "The refresh token is invalid or expired.");
  }

  const pair = await signTokenPair(
    user,
    client,
    scopes.join(" "),
    organizationId,
    membership.roles,
    authTimeMs,
    undefined,
    resolveIssuer(request.url),
    membership.groups,
  );
  if (!pair.ok) {
    return tokenError("server_error", 500, "Token generation failed.");
  }

  const refreshLifetimeMs = getRefreshLifetimeMs(client.refreshTokenExpiryHours);
  if (refreshLifetimeMs === null) {
    return tokenError("server_error", 500, "Refresh token lifetime configuration is invalid.");
  }
  const refreshToken = generateOpaqueToken();
  const cappedExpiresAtMs = Math.min(nowMs + refreshLifetimeMs, familyExpiresAtMs);
  const rotated = await rotateRefreshToken(
    fields.refreshToken,
    {
      token: refreshToken,
      familyId: stored.familyId,
      userId: user.id,
      username: user.username,
      clientId: client.clientId,
      scope: stored.scope,
      authTimeMs,
      expiresAtMs: cappedExpiresAtMs,
    },
    nowMs,
  );
  if (!rotated) {
    const latest = await findRefreshToken(fields.refreshToken);
    if (
      latest?.consumedAt &&
      latest.familyId &&
      latest.familyExpiresAt &&
      !latest.revokedAt &&
      Number.isFinite(Date.parse(latest.familyExpiresAt)) &&
      Date.parse(latest.familyExpiresAt) > nowMs
    ) {
      await revokeRefreshTokenFamily(latest.familyId, nowMs);
    }
    return tokenError("invalid_grant", 400, "The refresh token is invalid or expired.");
  }

  return tokenResponse(pair, scopes.join(" "), refreshToken);
}
