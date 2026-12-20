import type { RequestHandler } from "./$types";
import { handleOidcRevocationRequest } from "#server/oidc-revocation-service";

export const POST: RequestHandler = ({ request }) => handleOidcRevocationRequest(request);
