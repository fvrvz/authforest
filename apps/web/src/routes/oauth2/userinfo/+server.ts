import { eq } from "drizzle-orm";
import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { db } from "void/db";
import { users } from "@schema";
import { isAccessTokenRevoked } from "#server/auth-state";
import { resolveIssuer } from "#server/auth-helpers";
import { InvalidOidcAccessTokenError, verifyOidcAccessToken } from "#server/crypto";
import { buildUserInfoClaims } from "#server/oidc-userinfo";

const noStoreHeaders = {
  "cache-control": "no-store",
  pragma: "no-cache",
};

function invalidToken(description: string): Response {
  return json(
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
  const authorization = request.headers.get("authorization") ?? "";
  const match = /^Bearer ([^\s]+)$/i.exec(authorization);
  const token = match?.[1];
  if (!token || token.length > 8_192) {
    return invalidToken("A valid bearer access token is required.");
  }

  let payload: Awaited<ReturnType<typeof verifyOidcAccessToken>>;
  try {
    payload = await verifyOidcAccessToken(token, resolveIssuer(request.url));
  } catch (error) {
    if (error instanceof InvalidOidcAccessTokenError) {
      return invalidToken("The access token is invalid or expired.");
    }
    throw error;
  }

  if (
    typeof payload.jti !== "string" ||
    typeof payload.sub !== "string" ||
    typeof payload.scope !== "string"
  ) {
    return invalidToken("The access token is invalid or expired.");
  }
  if (await isAccessTokenRevoked(payload.jti)) {
    return invalidToken("The access token is invalid or expired.");
  }

  const scopes = new Set(payload.scope.split(/\s+/).filter(Boolean));
  if (!scopes.has("openid")) {
    return invalidToken("The access token is invalid or expired.");
  }

  const user = await db.select().from(users).where(eq(users.id, payload.sub)).get();
  if (!user) {
    return invalidToken("The access token is invalid or expired.");
  }

  return json(buildUserInfoClaims(user, scopes), { headers: noStoreHeaders });
};

export const GET = handleUserInfo;
export const POST = handleUserInfo;
