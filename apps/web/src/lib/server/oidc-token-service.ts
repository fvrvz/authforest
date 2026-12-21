import { authenticateOAuthClient } from "#server/oidc-client-auth";
import { readTokenRequestForm } from "#server/oidc-token";
import type { TokenRequestFields } from "#server/oidc-token";
import { handleAuthorizationCodeGrant } from "./oidc-authorization-code-grant";
import { tokenError } from "./oidc-token-common";
import { handleRefreshTokenGrant } from "./oidc-refresh-token-grant";

export async function handleOidcTokenRequest(request: Request): Promise<Response> {
  const formResult = await readTokenRequestForm(request);
  if (!formResult.ok) {
    return tokenError("invalid_request", 400, "A valid URL-encoded token request is required.");
  }
  const fields: TokenRequestFields = formResult.value;
  if (!fields.grantType) {
    return tokenError("invalid_request", 400, "grant_type is required.");
  }
  if (fields.grantType !== "authorization_code" && fields.grantType !== "refresh_token") {
    return tokenError("unsupported_grant_type", 400, "The requested grant type is not supported.");
  }

  const authentication = await authenticateOAuthClient(request, fields);
  if (!authentication.ok) {
    return authentication.response;
  }
  const { client, organizationId } = authentication;

  if (!client.grantTypes.split(/\s+/).includes(fields.grantType)) {
    return tokenError("unauthorized_client", 400, "This client is not allowed to use this grant.");
  }

  if (fields.grantType === "authorization_code") {
    return handleAuthorizationCodeGrant(request, fields, client, organizationId);
  }
  return handleRefreshTokenGrant(request, fields, client, organizationId);
}
