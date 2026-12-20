import type { RequestHandler } from "./$types";
import { handleOidcTokenRequest } from "#server/oidc-token-service";

export const POST: RequestHandler = ({ request }) => handleOidcTokenRequest(request);
