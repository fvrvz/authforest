import { redirect } from "@sveltejs/kit";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  getAdminOrganizationSession,
  getAdminSession,
} from "#server/admin-session";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ request, cookies, setHeaders }) => {
  if (request.method === "GET") {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
  }
  const identity = await getAdminSession(cookies);
  if (!identity) redirect(303, "/admin/login");
  const admin = await getAdminOrganizationSession(
    cookies,
    cookies.get(ACTIVE_ORGANIZATION_COOKIE) ?? "",
  );
  if (!admin) redirect(303, "/admin");
  return { organization: admin.organization };
};
