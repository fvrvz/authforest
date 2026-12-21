import { eq, sql } from "drizzle-orm";
import { error, redirect } from "@sveltejs/kit";
import { db } from "void/db";
import {
  organizationClients,
  organizationMemberships,
  organizationRoles,
  organizations,
} from "@schema";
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

  const overview = await db
    .select({
      activeMembers: sql<number>`(
        SELECT COUNT(*) FROM ${organizationMemberships}
        WHERE ${organizationMemberships.organizationId} = ${admin.organization.id}
          AND ${organizationMemberships.status} = 'active'
      )`,
      applications: sql<number>`(
        SELECT COUNT(*) FROM ${organizationClients}
        WHERE ${organizationClients.organizationId} = ${admin.organization.id}
      )`,
      roles: sql<number>`(
        SELECT COUNT(*) FROM ${organizationRoles}
        WHERE ${organizationRoles.organizationId} = ${admin.organization.id}
      )`,
    })
    .from(organizations)
    .where(eq(organizations.id, admin.organization.id))
    .get();
  if (!overview) error(404, "Organization not found");

  return { organization: admin.organization, overview };
};
