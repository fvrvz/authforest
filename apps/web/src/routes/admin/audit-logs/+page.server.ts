import { redirect } from "@sveltejs/kit";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  getAdminOrganizationSession,
  getAdminSession,
} from "#server/admin-session";
import { listOrganizationAuditEventsPage } from "#server/services/audit-log";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ request, url, cookies, setHeaders }) => {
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

  const resourceType = url.searchParams.get("resourceType")?.trim() || undefined;
  const action = url.searchParams.get("action")?.trim() || undefined;
  const cursor = url.searchParams.get("cursor")?.trim() || undefined;
  const page = await listOrganizationAuditEventsPage(admin.organization.id, {
    limit: 50,
    cursor,
    resourceType,
    action,
  });

  return {
    organization: admin.organization,
    events: page.events,
    hasMore: page.hasMore,
    nextCursor: page.nextCursor,
    filters: {
      resourceType: resourceType ?? "",
      action: action ?? "",
      cursor: cursor ?? "",
    },
  };
};
