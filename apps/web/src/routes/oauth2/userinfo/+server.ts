import type { RequestHandler } from "./$types";
import { authenticateOidcBearer } from "#server/auth-helpers";
import { buildUserInfoClaims } from "#server/oidc-userinfo";

const noStoreHeaders = {
  "cache-control": "no-store",
  pragma: "no-cache",
};

function invalidToken(description: string): Response {
  return Response.json(
    { error: "invalid_token", error_description: description },
    {
      status: 401,
      headers: {
        ...noStoreHeaders,
        "www-authenticate": 'Bearer realm="oauth2/userinfo", error="invalid_token"',
      },
    },
  );
}

const handleUserInfo: RequestHandler = async ({ request }) => {
  const authenticated = await authenticateOidcBearer(request);
  if (!authenticated) return invalidToken("The access token is invalid or expired.");
  const { principal, scopes } = authenticated;
  if (!scopes.has("openid")) {
    return invalidToken("The access token is invalid or expired.");
  }
  if (!principal.organizationId || !principal.updatedAt) {
    return invalidToken("The access token is invalid or expired.");
  }

  const claims = buildUserInfoClaims(
    {
      id: principal.userId,
      username: principal.username,
      email: principal.email,
      emailVerified: principal.emailVerified,
      firstName: principal.firstName,
      lastName: principal.lastName,
      avatarUrl: principal.avatarUrl,
      updatedAt: principal.updatedAt,
    },
    scopes,
  );
  claims.org_id = principal.organizationId;
  return Response.json(claims, { headers: noStoreHeaders });
};

export const GET = handleUserInfo;
export const POST = handleUserInfo;
