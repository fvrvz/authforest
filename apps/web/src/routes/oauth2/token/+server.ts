import { eq } from "drizzle-orm";
import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { db } from "void/db";
import { oauthClients, users } from "@schema";
import { findAuthorizationCode, consumeAuthorizationCode } from "#server/auth-state";
import { resolveIssuer } from "#server/auth-helpers";
import { signRs256Jwt, verifyPassword, verifyPkceS256 } from "#server/crypto";
import {
  parseClientAuthentication,
  readTokenRequestForm,
  type ClientAuthentication,
} from "#server/oidc-token";
import { ensureSeeded } from "#server/seed";
import { isSafeRedirectUri } from "#server/oidc-authorize";
import { RedirectUrisSchema } from "#schemas/oauth.schema";
import * as v from "valibot";

const noStoreHeaders = {
  "cache-control": "no-store",
  pragma: "no-cache",
};
const supportedScopes = new Set(["openid", "profile", "email"]);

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

function hasAuthenticatedClient(
  client: typeof oauthClients.$inferSelect,
  authentication: ClientAuthentication,
): authentication is Extract<
  ClientAuthentication,
  { method: "client_secret_basic" | "client_secret_post" }
> {
  return client.clientType === "confidential" && authentication.method !== "none";
}

export const POST: RequestHandler = async ({ request }) => {
  const formResult = await readTokenRequestForm(request);
  if (!formResult.ok) {
    return tokenError("invalid_request", 400, "A valid URL-encoded token request is required.");
  }
  const fields = formResult.value;
  if (!fields.grantType) {
    return tokenError("invalid_request", 400, "grant_type is required.");
  }
  if (fields.grantType !== "authorization_code") {
    return tokenError(
      "unsupported_grant_type",
      400,
      "Only authorization_code is currently supported.",
    );
  }
  if (!fields.code || !fields.redirectUri || !fields.codeVerifier) {
    return tokenError(
      "invalid_request",
      400,
      "code, redirect_uri, and code_verifier are required.",
    );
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
  if (!client || !client.grantTypes.split(/\s+/).includes("authorization_code")) {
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

  const requestedScopes = pendingCode.scope.split(/\s+/).filter(Boolean);
  const clientScopes = new Set(client.scopes.split(/\s+/).filter(Boolean));
  if (
    requestedScopes.length === 0 ||
    new Set(requestedScopes).size !== requestedScopes.length ||
    !requestedScopes.includes("openid") ||
    requestedScopes.some((scope) => !supportedScopes.has(scope) || !clientScopes.has(scope))
  ) {
    return tokenError("invalid_grant", 400, "The authorization grant is invalid or expired.");
  }

  const user = await db.select().from(users).where(eq(users.id, pendingCode.userId)).get();
  if (!user) {
    return tokenError("invalid_grant", 400, "The authorization grant is invalid or expired.");
  }

  const accessTokenLifetime = getTokenLifetimeSeconds(client.accessTokenExpiryMinutes);
  const idTokenLifetime = getTokenLifetimeSeconds(client.idTokenExpiryMinutes);
  if (accessTokenLifetime === null || idTokenLifetime === null) {
    return tokenError("server_error", 500, "OAuth client token lifetime configuration is invalid.");
  }

  const issuer = resolveIssuer(request.url);
  if (!Number.isFinite(pendingCode.issuedAtMs)) {
    return tokenError("server_error", 500, "Authorization code storage is invalid.");
  }
  const scopeSet = new Set(requestedScopes);
  const accessTokenClaims = {
    sub: user.id,
    client_id: client.clientId,
    scope: requestedScopes.join(" "),
  };
  const idTokenClaims: Record<string, string | boolean | number> = {
    sub: user.id,
    auth_time: Math.floor(pendingCode.issuedAtMs / 1000),
  };
  if (pendingCode.nonce) {
    idTokenClaims.nonce = pendingCode.nonce;
  }
  if (scopeSet.has("profile")) {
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
  if (scopeSet.has("email")) {
    idTokenClaims.email = user.email;
    idTokenClaims.email_verified = user.emailVerified;
  }

  let accessToken: string;
  let idToken: string;
  try {
    [accessToken, idToken] = await Promise.all([
      signRs256Jwt(accessTokenClaims, accessTokenLifetime, issuer, client.clientId, "access"),
      signRs256Jwt(idTokenClaims, idTokenLifetime, issuer, client.clientId, "id"),
    ]);
  } catch {
    console.error(JSON.stringify({ event: "oidc.token_generation_failed" }));
    return tokenError("server_error", 500, "Token generation failed.");
  }

  const authorizationCode = await consumeAuthorizationCode(
    fields.code,
    client.clientId,
    fields.redirectUri,
  );
  if (!authorizationCode) {
    return tokenError("invalid_grant", 400, "The authorization grant is invalid or expired.");
  }

  return json(
    {
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: accessTokenLifetime,
      id_token: idToken,
      scope: authorizationCode.scope,
    },
    { headers: noStoreHeaders },
  );
};
