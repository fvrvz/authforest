import { users } from "@schema";
import type { oauthClients } from "@schema";
import { signRs256Jwt } from "#server/crypto";

const noStoreHeaders = {
  "cache-control": "no-store",
  pragma: "no-cache",
};
const supportedScopes = new Set(["openid", "profile", "email", "offline_access", "profile:write"]);

export function tokenError(
  code: string,
  status: number,
  description: string,
  authenticate = false,
): Response {
  const headers = new Headers(noStoreHeaders);
  if (authenticate) {
    headers.set("www-authenticate", 'Basic realm="oauth2/token"');
  }
  return Response.json({ error: code, error_description: description }, { status, headers });
}

export function getTokenLifetimeSeconds(minutes: number): number | null {
  if (!Number.isSafeInteger(minutes) || minutes < 1 || minutes > 24 * 60) {
    return null;
  }
  return minutes * 60;
}

export function getRefreshLifetimeMs(hours: number): number | null {
  if (!Number.isSafeInteger(hours) || hours < 1 || hours > 24 * 30) {
    return null;
  }
  return hours * 60 * 60 * 1000;
}

export function parseAllowedScopes(
  scope: string,
  clientScopes: ReadonlySet<string>,
): string[] | null {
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

export async function signTokenPair(
  user: typeof users.$inferSelect,
  client: typeof oauthClients.$inferSelect,
  scope: string,
  organizationId: string,
  organizationRoles: ReadonlyArray<string>,
  authTimeMs: number,
  nonce: string | undefined,
  issuer: string,
  organizationGroups: ReadonlyArray<string> = [],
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
    org_id: organizationId,
    org_roles: [...organizationRoles],
    org_groups: [...organizationGroups],
  };
  const idTokenClaims: Record<string, string | boolean | number | string[]> = {
    sub: user.id,
    auth_time: Math.floor(authTimeMs / 1000),
    org_id: organizationId,
    org_roles: [...organizationRoles],
    org_groups: [...organizationGroups],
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

export function tokenResponse(
  pair: Extract<Awaited<ReturnType<typeof signTokenPair>>, { ok: true }>,
  scope: string,
  refreshToken?: string,
): Response {
  return Response.json(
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
