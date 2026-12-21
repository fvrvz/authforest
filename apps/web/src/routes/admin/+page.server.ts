import { error, redirect } from "@sveltejs/kit";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  getAdminOrganizations,
  getAdminSession,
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

  return {
    organizations,
    activeOrganizationSlug: cookies.get(ACTIVE_ORGANIZATION_COOKIE) ?? null,
    isPlatformAdmin: identity.isPlatformAdmin,
  };
};
