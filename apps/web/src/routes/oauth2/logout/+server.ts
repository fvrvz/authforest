import type { RequestHandler } from "./$types";
import { handleOidcLogoutRequest } from "#server/oidc-logout-service";

export const GET: RequestHandler = (event) => handleOidcLogoutRequest(event);
export const POST: RequestHandler = (event) => handleOidcLogoutRequest(event);
