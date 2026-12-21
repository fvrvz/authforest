import { eq } from "drizzle-orm";
import { redirect } from "@sveltejs/kit";
import { db } from "void/db";
import { oauthClients, organizationClients } from "@schema";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  getAdminOrganizationSession,
  getAdminSession,
} from "#server/admin-session";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ request, cookies, url, setHeaders }) => {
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

  const clients = await db
    .select({
      clientId: oauthClients.clientId,
      clientName: oauthClients.clientName,
      clientType: oauthClients.clientType,
      passwordLoginEnabled: oauthClients.passwordLoginEnabled,
      passkeyLoginEnabled: oauthClients.passkeyLoginEnabled,
    })
    .from(oauthClients)
    .innerJoin(organizationClients, eq(organizationClients.clientId, oauthClients.clientId))
    .where(eq(organizationClients.organizationId, admin.organization.id))
    .orderBy(oauthClients.clientName);

  return {
    organization: admin.organization,
    clients,
    deleted: url.searchParams.get("deleted") === "1",
  };
};
