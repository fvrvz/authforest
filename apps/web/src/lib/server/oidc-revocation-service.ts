import { json } from "@sveltejs/kit";
import { authenticateOAuthClient } from "#server/oidc-client-auth";
import { resolveIssuer } from "#server/auth-helpers";
import { revokeAccessToken } from "#server/auth-state";
import { InvalidOidcAccessTokenError, verifyOidcAccessToken } from "#server/crypto";
import { revokeRefreshToken } from "#server/refresh-token-state";
import { readTokenRequestForm } from "#server/oidc-token";

const noStoreHeaders = {
  "cache-control": "no-store",
  pragma: "no-cache",
};

function revocationError(code: string, description: string, status = 400): Response {
  return json({ error: code, error_description: description }, { status, headers: noStoreHeaders });
}

async function revokeAccessTokenForClient(
  token: string,
  clientId: string,
  issuer: string,
): Promise<boolean> {
  let payload: Awaited<ReturnType<typeof verifyOidcAccessToken>>;
  try {
    payload = await verifyOidcAccessToken(token, issuer);
  } catch (error) {
    if (error instanceof InvalidOidcAccessTokenError) {
      return false;
    }
    throw error;
  }

  if (payload.client_id !== clientId) {
    return false;
  }
  if (
    typeof payload.jti !== "string" ||
    typeof payload.iat !== "number" ||
    typeof payload.exp !== "number"
  ) {
    throw new Error("Verified OIDC access-token claims are incomplete");
  }

  await revokeAccessToken(payload.jti, payload.iat * 1000, payload.exp * 1000);
  return true;
}

export async function handleOidcRevocationRequest(request: Request): Promise<Response> {
  const formResult = await readTokenRequestForm(request);
  if (!formResult.ok) {
    return revocationError(
      "invalid_request",
      "A valid URL-encoded revocation request is required.",
    );
  }
  const fields = formResult.value;
  const token = fields.token;
  if (!token) {
    return revocationError("invalid_request", "token is required.");
  }

  const authentication = await authenticateOAuthClient(request, fields, "revoke");
  if (!authentication.ok) {
    return authentication.response;
  }

  const attemptRefresh = () => revokeRefreshToken(token, authentication.client.clientId);
  const attemptAccess = () =>
    revokeAccessTokenForClient(token, authentication.client.clientId, resolveIssuer(request.url));
  const hint = fields.tokenTypeHint;
  const revoked = hint === "access_token" ? await attemptAccess() : await attemptRefresh();

  if (!revoked) {
    if (hint === "access_token") {
      await attemptRefresh();
    } else {
      await attemptAccess();
    }
  }

  return new Response(null, { status: 200, headers: noStoreHeaders });
}
