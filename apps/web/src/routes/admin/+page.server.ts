import { error, redirect } from "@sveltejs/kit";
import {
  getAdminOrganizations,
  getAdminSession,
  setActiveOrganizationCookie,
} from "#server/admin-session";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ cookies, request, setHeaders }) => {
  if (request.method === "GET") {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
  }
  const identity = await getAdminSession(cookies);
  if (!identity) redirect(303, "/admin/login");

  const organizations = await getAdminOrganizations(identity);
  if (organizations.length === 0) error(403, "No active organization access is available");
  const [onlyOrganization] = organizations;
  if (onlyOrganization && organizations.length === 1) {
    setActiveOrganizationCookie(cookies, onlyOrganization.slug);
    redirect(303, "/admin/overview");
  }

  return {
    organizations,
    isPlatformAdmin: identity.isPlatformAdmin,
  };
};
