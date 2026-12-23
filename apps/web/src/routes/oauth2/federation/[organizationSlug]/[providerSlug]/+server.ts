import { error, redirect } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { startFederationLogin } from "#server/services/oidc-federation";

export const GET: RequestHandler = async ({ params, url }) => {
  const result = await startFederationLogin({
    organizationSlug: params.organizationSlug,
    providerSlug: params.providerSlug,
    origin: url.origin,
    returnTo: url.searchParams.get("return_to"),
  });
  if (!result.ok) {
    error(result.status, result.error);
  }
  redirect(303, result.redirectUrl, { external: true });
};
