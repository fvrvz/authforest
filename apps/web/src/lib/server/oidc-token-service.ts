import { authenticateOAuthClient } from "#server/oidc-client-auth";
import { readTokenRequestForm } from "#server/oidc-token";
import type { TokenRequestFields } from "#server/oidc-token";
import { handleAuthorizationCodeGrant } from "./oidc-authorization-code-grant";
import { tokenError } from "./oidc-token-common";
import { handleRefreshTokenGrant } from "./oidc-refresh-token-grant";
import { recordAuthDecision } from "#server/services/auth-decisions";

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
    await recordAuthDecision({
      organizationId,
      action: "auth_decision.token_denied",
      clientId: client.clientId,
      outcome: "deny",
      reason: "grant_type_not_allowed",
      grantType: fields.grantType,
    });
    return tokenError("unauthorized_client", 400, "This client is not allowed to use this grant.");
  }

  const response =
    fields.grantType === "authorization_code"
      ? await handleAuthorizationCodeGrant(request, fields, client, organizationId)
      : await handleRefreshTokenGrant(request, fields, client, organizationId);

  await recordAuthDecision({
    organizationId,
    action: response.ok ? "auth_decision.token_issued" : "auth_decision.token_denied",
    clientId: client.clientId,
    outcome: response.ok ? "allow" : "deny",
    reason: response.ok ? "grant_verified" : `token_http_${response.status}`,
    grantType: fields.grantType,
  });
  return response;
}
