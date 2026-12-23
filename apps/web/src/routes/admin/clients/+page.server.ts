import { and, eq, or, sql } from "drizzle-orm";
import { redirect } from "@sveltejs/kit";
import { db } from "void/db";
import { oauthClients, organizationClients } from "@schema";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  getAdminOrganizationSession,
  getAdminSession,
} from "#server/admin-session";
import type { PageServerLoad } from "./$types";

const CLIENTS_PAGE_SIZE = 20;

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

  const q = url.searchParams.get("q")?.trim() ?? "";
  const rawType = url.searchParams.get("type")?.trim() ?? "";
  const clientType = rawType === "public" || rawType === "confidential" ? rawType : "";
  const parsedPage = Number.parseInt(url.searchParams.get("page") ?? "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const offset = (page - 1) * CLIENTS_PAGE_SIZE;

  const conditions = [eq(organizationClients.organizationId, admin.organization.id)];
  if (clientType) {
    conditions.push(eq(oauthClients.clientType, clientType));
  }
  if (q) {
    const pattern = `%${q}%`;
    const searchCond = or(
      sql`LOWER(${oauthClients.clientName}) LIKE LOWER(${pattern})`,
      sql`LOWER(${oauthClients.clientId}) LIKE LOWER(${pattern})`,
    );
    if (searchCond) conditions.push(searchCond);
  }
  const whereClause = and(...conditions);

  const [clients, countRow] = await Promise.all([
    db
      .select({
        clientId: oauthClients.clientId,
        clientName: oauthClients.clientName,
        clientType: oauthClients.clientType,
        passwordLoginEnabled: oauthClients.passwordLoginEnabled,
        passkeyLoginEnabled: oauthClients.passkeyLoginEnabled,
      })
      .from(oauthClients)
      .innerJoin(organizationClients, eq(organizationClients.clientId, oauthClients.clientId))
      .where(whereClause)
      .orderBy(oauthClients.clientName)
      .limit(CLIENTS_PAGE_SIZE)
      .offset(offset),
    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(oauthClients)
      .innerJoin(organizationClients, eq(organizationClients.clientId, oauthClients.clientId))
      .where(whereClause)
      .get(),
  ]);

  return {
    organization: admin.organization,
    clients,
    pagination: {
      page,
      pageSize: CLIENTS_PAGE_SIZE,
      total: countRow?.count ?? 0,
    },
    filters: { q, type: clientType },
    deleted: url.searchParams.get("deleted") === "1",
  };
};
