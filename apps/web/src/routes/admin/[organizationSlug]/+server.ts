import { error, redirect } from "@sveltejs/kit";
import {
  getAdminOrganizationSession,
  getAdminSession,
  setActiveOrganizationCookie,
} from "#server/admin-session";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ cookies, params }) => {
  const context = await getAdminOrganizationSession(cookies, params.organizationSlug);
  if (!context) {
    if (!(await getAdminSession(cookies))) redirect(303, "/admin/login");
    error(404, "Organization not found");
  }

  setActiveOrganizationCookie(cookies, context.organization.slug);
  redirect(303, "/admin/overview");
};
