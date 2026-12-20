import { eq } from "drizzle-orm";
import { json } from "@sveltejs/kit";
import { db } from "void/db";
import { oauthClients, users } from "@schema";
import { consumeAuthorizationCode, findAuthorizationCode } from "#server/auth-state";
import { resolveIssuer } from "#server/auth-helpers";
import { generateOpaqueToken, signRs256Jwt, verifyPassword, verifyPkceS256 } from "#server/crypto";
import {
  consumeCodeWithRefreshToken,
  findRefreshToken,
  revokeRefreshTokenFamily,
  rotateRefreshToken,
  type NewRefreshToken,
} from "#server/refresh-token-state";
import { ensureSeeded } from "#server/seed";
import { isSafeRedirectUri } from "#server/oidc-authorize";
import {
  parseClientAuthentication,
  readTokenRequestForm,
  type ClientAuthentication,
  type TokenRequestFields,
} from "#server/oidc-token";
import { RedirectUrisSchema } from "#schemas/oauth.schema";
import * as v from "valibot";

const noStoreHeaders = {
  "cache-control": "no-store",
  pragma: "no-cache",
};
const supportedScopes = new Set(["openid", "profile", "email", "offline_access"]);

function tokenError(
  code: string,
  status: number,
  description: string,
  authenticate = false,
): Response {
  const headers = new Headers(noStoreHeaders);
  if (authenticate) {
    headers.set("www-authenticate", 'Basic realm="oauth2/token"');
  }
  return json({ error: code, error_description: description }, { status, headers });
}

function getRegisteredRedirectUris(value: string): string[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  const result = v.safeParse(RedirectUrisSchema, parsed);
  if (!result.success || result.output.some((uri) => !isSafeRedirectUri(uri))) {
    return null;
  }
  return result.output;
}

function getTokenLifetimeSeconds(minutes: number): number | null {
  if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > 24 * 60) {
    return null;
  }
  return minutes * 60;
}

function getRefreshLifetimeMs(hours: number): number | null {
  if (!Number.isSafeInteger(hours) || hours < 1 || hours > 24 * 30) {
    return null;
  }
  return hours * 60 * 60 * 1000;
}

function hasAuthenticatedClient(
  client: typeof oauthClients.$inferSelect,
  authentication: ClientAuthentication,
): authentication is Extract<
  ClientAuthentication,
  { method: "client_secret_basic" | "client_secret_post" }
> {
  return client.clientType === "confidential" && authentication.method !== "none";
}

function parseAllowedScopes(scope: string, clientScopes: ReadonlySet<string>): string[] | null {
  const scopes = scope.trim().split(/\s+/).filter(Boolean);
  if (
    scopes.length === 0 ||
    new Set(scopes).size !== scopes.length ||
    !scopes.includes("openid") ||
    scopes.some((item) => !supportedScopes.has(item) || !clientScopes.has(item))
  ) {
    return null;
  }
  return scopes;
}

async function signTokenPair(
  user: typeof users.$inferSelect,
  client: typeof oauthClients.$inferSelect,
  scope: string,
  authTimeMs: number,
  nonce: string | undefined,
  issuer: string,
): Promise<
  | {
      readonly ok: true;
      readonly accessToken: string;
      readonly idToken: string;
      readonly expiresIn: number;
    }
  | { readonly ok: false }
> {
  const accessTokenLifetime = getTokenLifetimeSeconds(client.accessTokenExpiryMinutes);
  const idTokenLifetime = getTokenLifetimeSeconds(client.idTokenExpiryMinutes);
  if (accessTokenLifetime === null || idTokenLifetime === null || !Number.isFinite(authTimeMs)) {
    return { ok: false };
  }

  const scopes = new Set(scope.split(/\s+/).filter(Boolean));
  const accessTokenClaims = {
    sub: user.id,
    client_id: client.clientId,
    scope,
  };
  const idTokenClaims: Record<string, string | boolean | number> = {
    sub: user.id,
    auth_time: Math.floor(authTimeMs / 1000),
  };
  if (nonce) {
    idTokenClaims.nonce = nonce;
  }
  if (scopes.has("profile")) {
    idTokenClaims.name = `${user.firstName} ${user.lastName}`.trim() || user.username;
    if (user.firstName) {
      idTokenClaims.given_name = user.firstName;
    }
    if (user.lastName) {
      idTokenClaims.family_name = user.lastName;
    }
    idTokenClaims.preferred_username = user.username;
    if (user.avatarUrl) {
      idTokenClaims.picture = user.avatarUrl;
    }
  }
  if (scopes.has("email")) {
    idTokenClaims.email = user.email;
    idTokenClaims.email_verified = user.emailVerified;
  }

  try {
    const [accessToken, idToken] = await Promise.all([
      signRs256Jwt(accessTokenClaims, accessTokenLifetime, issuer, client.clientId, "access"),
      signRs256Jwt(idTokenClaims, idTokenLifetime, issuer, client.clientId, "id"),
    ]);
    return { ok: true, accessToken, idToken, expiresIn: accessTokenLifetime };
  } catch {
    console.error(JSON.stringify({ event: "oidc.token_generation_failed" }));
    return { ok: false };
  }
}

function tokenResponse(
  pair: Extract<Awaited<ReturnType<typeof signTokenPair>>, { ok: true }>,
  scope: string,
  refreshToken?: string,
): Response {
  return json(
    {
      access_token: pair.accessToken,
      token_type: "Bearer",
      expires_in: pair.expiresIn,
      id_token: pair.idToken,
      scope,
      ...(refreshToken ? { refresh_token: refreshToken } : {}),
    },
    { headers: noStoreHeaders },
  );
}

async function handleAuthorizationCodeGrant(
  request: Request,
  fields: TokenRequestFields,
  client: typeof oauthClients.$inferSelect,
): Promise<Response> {
  if (!fields.code || !fields.redirectUri || !fields.codeVerifier) {
    return tokenError(
      "invalid_request",
      400,
      "code, redirect_uri, and code_verifier are required.",
    );
  }

  const registeredRedirectUris = getRegisteredRedirectUris(client.redirectUrisJson);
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

  const issuer = resolveIssuer(request.url);
  const pair = await signTokenPair(
    user,
    client,
    scopes.join(" "),
    pendingCode.issuedAtMs,
    pendingCode.nonce || undefined,
    issuer,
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

async function handleRefreshTokenGrant(
  request: Request,
  fields: TokenRequestFields,
  client: typeof oauthClients.$inferSelect,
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

  const pair = await signTokenPair(
    user,
    client,
    scopes.join(" "),
    authTimeMs,
    undefined,
    resolveIssuer(request.url),
  );
  if (!pair.ok) {
    return tokenError("server_error", 500, "Token generation failed.");
  }

  const refreshLifetimeMs = getRefreshLifetimeMs(client.refreshTokenExpiryHours);
  if (refreshLifetimeMs === null) {
    return tokenError("server_error", 500, "Refresh token lifetime configuration is invalid.");
  }
  const refreshToken = generateOpaqueToken();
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
      expiresAtMs: nowMs + refreshLifetimeMs,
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

export async function handleOidcTokenRequest(request: Request): Promise<Response> {
  const formResult = await readTokenRequestForm(request);
  if (!formResult.ok) {
    return tokenError("invalid_request", 400, "A valid URL-encoded token request is required.");
  }
  const fields = formResult.value;
  if (!fields.grantType) {
    return tokenError("invalid_request", 400, "grant_type is required.");
  }
  if (fields.grantType !== "authorization_code" && fields.grantType !== "refresh_token") {
    return tokenError("unsupported_grant_type", 400, "The requested grant type is not supported.");
  }

  const authenticationResult = parseClientAuthentication(
    request.headers.get("authorization"),
    fields,
  );
  if (!authenticationResult.ok) {
    return tokenError(
      "invalid_client",
      401,
      "Client authentication failed.",
      request.headers.has("authorization"),
    );
  }
  const authentication = authenticationResult.value;

  await ensureSeeded();
  const client = await db
    .select()
    .from(oauthClients)
    .where(eq(oauthClients.clientId, authentication.clientId))
    .get();
  if (!client) {
    return tokenError(
      "invalid_client",
      401,
      "Client authentication failed.",
      authentication.method === "client_secret_basic",
    );
  }

  if (client.clientType === "public") {
    if (authentication.method !== "none") {
      return tokenError("invalid_client", 401, "Client authentication failed.");
    }
  } else if (
    !hasAuthenticatedClient(client, authentication) ||
    !(await verifyPassword(authentication.clientSecret, client.clientSecretHash))
  ) {
    return tokenError(
      "invalid_client",
      401,
      "Client authentication failed.",
      authentication.method === "client_secret_basic",
    );
  }

  if (!client.grantTypes.split(/\s+/).includes(fields.grantType)) {
    return tokenError("unauthorized_client", 400, "This client is not allowed to use this grant.");
  }

  if (fields.grantType === "authorization_code") {
    return handleAuthorizationCodeGrant(request, fields, client);
  }
  return handleRefreshTokenGrant(request, fields, client);
}
