import { eq } from "drizzle-orm";
import { db } from "void/db";
import { users } from "@schema";
import type { oauthClients } from "@schema";
import { consumeAuthorizationCode, findAuthorizationCode } from "#server/auth-state";
import { resolveIssuer } from "#server/auth-helpers";
import { generateOpaqueToken, verifyPkceS256 } from "#server/crypto";
import { consumeCodeWithRefreshToken, type NewRefreshToken } from "#server/refresh-token-state";
import { parseRegisteredUris } from "#server/oidc-client-config";
import { isSafeRedirectUri } from "#server/oidc-authorize";
import { getActiveOrganizationMembership } from "#server/tenancy";
import type { TokenRequestFields } from "#server/oidc-token";
import {
  getRefreshLifetimeMs,
  parseAllowedScopes,
  signTokenPair,
  tokenError,
  tokenResponse,
} from "./oidc-token-common";

export async function handleAuthorizationCodeGrant(
  request: Request,
  fields: TokenRequestFields,
  client: typeof oauthClients.$inferSelect,
  organizationId: string,
): Promise<Response> {
  if (!fields.code || !fields.redirectUri || !fields.codeVerifier) {
    return tokenError(
      "invalid_request",
      400,
      "code, redirect_uri, and code_verifier are required.",
    );
  }

  const registeredRedirectUris = parseRegisteredUris(client.redirectUrisJson);
  if (!registeredRedirectUris) {
    return tokenError("server_error", 500, "OAuth client configuration is invalid.");
  }
  if (
    !isSafeRedirectUri(fields.redirectUri) ||
    !registeredRedirectUris.includes(fields.redirectUri)
  ) {
    return tokenError("invalid_grant", 400, "The authorization grant is invalid or expired.");
  }

  const pendingCode = await findAuthorizationCode(fields.code, client.clientId, fields.redirectUri);
  if (
    !pendingCode ||
    pendingCode.codeChallengeMethod !== "S256" ||
    !(await verifyPkceS256(fields.codeVerifier, pendingCode.codeChallenge))
  ) {
    return tokenError("invalid_grant", 400, "The authorization grant is invalid or expired.");
  }

  const clientScopes = new Set(client.scopes.split(/\s+/).filter(Boolean));
  const scopes = parseAllowedScopes(pendingCode.scope, clientScopes);
  if (!scopes) {
    return tokenError("invalid_grant", 400, "The authorization grant is invalid or expired.");
  }

  const user = await db.select().from(users).where(eq(users.id, pendingCode.userId)).get();
  if (!user) {
    return tokenError("invalid_grant", 400, "The authorization grant is invalid or expired.");
  }
  const membership = await getActiveOrganizationMembership(user.id, organizationId);
  if (!membership) {
    await consumeAuthorizationCode(fields.code, client.clientId, fields.redirectUri);
    return tokenError("invalid_grant", 400, "The authorization grant is invalid or expired.");
  }

  const issuer = resolveIssuer(request.url);
  const pair = await signTokenPair(
    user,
    client,
    scopes.join(" "),
    organizationId,
    membership.roles,
    pendingCode.issuedAtMs,
    pendingCode.nonce || undefined,
    issuer,
    membership.groups,
  );
  if (!pair.ok) {
    return tokenError("server_error", 500, "Token generation failed.");
  }

  if (scopes.includes("offline_access")) {
    const refreshLifetimeMs = getRefreshLifetimeMs(client.refreshTokenExpiryHours);
    if (refreshLifetimeMs === null) {
      return tokenError("server_error", 500, "Refresh token lifetime configuration is invalid.");
    }
    const nowMs = Date.now();
    const refreshToken = generateOpaqueToken();
    const refreshRecord: NewRefreshToken = {
      token: refreshToken,
      familyId: crypto.randomUUID(),
      userId: user.id,
      username: user.username,
      clientId: client.clientId,
      scope: scopes.join(" "),
      authTimeMs: pendingCode.issuedAtMs,
      expiresAtMs: nowMs + refreshLifetimeMs,
    };
    const consumed = await consumeCodeWithRefreshToken(
      {
        code: fields.code,
        codeExpiresAtMs: pendingCode.expiresAtMs,
        clientId: client.clientId,
        redirectUri: fields.redirectUri,
        codeChallenge: pendingCode.codeChallenge,
        codeChallengeMethod: pendingCode.codeChallengeMethod,
        scope: pendingCode.scope,
        refreshToken: refreshRecord,
      },
      nowMs,
    );
    if (!consumed) {
      return tokenError("invalid_grant", 400, "The authorization grant is invalid or expired.");
    }
    return tokenResponse(pair, scopes.join(" "), refreshToken);
  }

  const consumed = await consumeAuthorizationCode(fields.code, client.clientId, fields.redirectUri);
  if (!consumed) {
    return tokenError("invalid_grant", 400, "The authorization grant is invalid or expired.");
  }
  return tokenResponse(pair, scopes.join(" "));
}
