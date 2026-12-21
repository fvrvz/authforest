import { error, redirect } from "@sveltejs/kit";
import {
  ACTIVE_ORGANIZATION_COOKIE,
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

  const activeOrganization = organizations.find(
    ({ slug }) => slug === cookies.get(ACTIVE_ORGANIZATION_COOKIE),
  );
  const defaultOrganization = activeOrganization ?? organizations[0];
  if (!defaultOrganization) error(403, "No active organization access is available");
  setActiveOrganizationCookie(cookies, defaultOrganization.slug);
  redirect(303, "/admin/overview");
};
