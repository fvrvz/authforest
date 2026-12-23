import { eq, sql } from "drizzle-orm";
import { error, redirect } from "@sveltejs/kit";
import { db } from "void/db";
import {
  organizationClients,
  organizationGroups,
  organizationMemberships,
  organizationRoles,
  organizations,
} from "@schema";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  getAdminOrganizationSession,
  getAdminSession,
} from "#server/admin-session";
import { countActiveOrganizationSessions } from "#server/services/admin-sessions";
import { listOrganizationAuditEvents } from "#server/services/audit-log";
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

  const [overview, activeSessions, recentEvents] = await Promise.all([
    db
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
        groups: sql<number>`(
          SELECT COUNT(*) FROM ${organizationGroups}
          WHERE ${organizationGroups.organizationId} = ${admin.organization.id}
        )`,
      })
      .from(organizations)
      .where(eq(organizations.id, admin.organization.id))
      .get(),
    countActiveOrganizationSessions(admin.organization.id),
    listOrganizationAuditEvents(admin.organization.id, { limit: 5 }),
  ]);
  if (!overview) error(404, "Organization not found");

  const issuer = url.origin;
  const endpoints = [
    { label: "Discovery", url: `${issuer}/.well-known/openid-configuration` },
    { label: "Authorization", url: `${issuer}/oauth2/authorize` },
    { label: "Token", url: `${issuer}/oauth2/token` },
    { label: "UserInfo", url: `${issuer}/oauth2/userinfo` },
    { label: "JWKS", url: `${issuer}/oauth2/jwks` },
  ];

  return {
    organization: admin.organization,
    overview: { ...overview, activeSessions },
    recentEvents,
    issuer,
    endpoints,
  };
};
