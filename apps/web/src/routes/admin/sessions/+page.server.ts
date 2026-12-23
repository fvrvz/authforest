import { fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import {
  AdminRevokeClientSessionsSchema,
  AdminRevokeSessionSchema,
  AdminRevokeUserSessionsSchema,
} from "#schemas/admin-session.schema";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  getAdminOrganizationSession,
  getAdminSession,
  requireOrganizationAdminSession,
} from "#server/admin-session";
import {
  listActiveOrganizationSessionsPage,
  revokeOrganizationClientSessions,
  revokeOrganizationSession,
  revokeOrganizationUserSessions,
} from "#server/services/admin-sessions";
import { recordAuditEvent } from "#server/services/audit-log";
import type { Actions, PageServerLoad } from "./$types";

const revokeSessionAdapter = valibot(AdminRevokeSessionSchema);
const revokeUserAdapter = valibot(AdminRevokeUserSessionsSchema);
const revokeClientAdapter = valibot(AdminRevokeClientSessionsSchema);

function setNoStoreHeaders(setHeaders: (headers: Record<string, string>) => void) {
  setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
}

export const load: PageServerLoad = async ({ request, url, cookies, setHeaders }) => {
  if (request.method === "GET") {
    setNoStoreHeaders(setHeaders);
  }
  const identity = await getAdminSession(cookies);
  if (!identity) redirect(303, "/admin/login");
  const admin = await getAdminOrganizationSession(
    cookies,
    cookies.get(ACTIVE_ORGANIZATION_COOKIE) ?? "",
  );
  if (!admin) redirect(303, "/admin");

  const q = url.searchParams.get("q")?.trim() ?? "";
  const clientId = url.searchParams.get("clientId")?.trim() ?? "";
  const parsedPage = Number.parseInt(url.searchParams.get("page") ?? "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  const [sessionsPage, revokeSessionForm, revokeUserForm, revokeClientForm] = await Promise.all([
    listActiveOrganizationSessionsPage(admin.organization.id, {
      page,
      pageSize: 25,
      q: q || undefined,
      clientId: clientId || undefined,
    }),
    superValidate(revokeSessionAdapter, { id: "admin-session-revoke" }),
    superValidate(revokeUserAdapter, { id: "admin-session-revoke-user" }),
    superValidate(revokeClientAdapter, { id: "admin-session-revoke-client" }),
  ]);

  return {
    organization: admin.organization,
    sessions: sessionsPage.sessions,
    clients: sessionsPage.clients,
    pagination: {
      page: sessionsPage.page,
      pageSize: sessionsPage.pageSize,
      total: sessionsPage.total,
    },
    filters: { q, clientId },
    forms: {
      revokeSession: revokeSessionForm,
      revokeUser: revokeUserForm,
      revokeClient: revokeClientForm,
    },
  };
};

export const actions: Actions = {
  revokeSession: async ({ request, cookies, setHeaders }) => {
    setNoStoreHeaders(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, revokeSessionAdapter);
    if (!form.valid) return fail(400, { form });
    const result = await revokeOrganizationSession(admin.organization.id, form.data.jti);
    if (!result.ok) return message(form, result.error, { status: result.status });
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "session.revoked",
      resourceType: "session",
      resourceId: form.data.jti,
      metadata: { revokedCount: result.revokedCount },
    });
    return message(form, result.message);
  },

  revokeUserSessions: async ({ request, cookies, setHeaders }) => {
    setNoStoreHeaders(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, revokeUserAdapter);
    if (!form.valid) return fail(400, { form });
    const result = await revokeOrganizationUserSessions(admin.organization.id, form.data.userId);
    if (!result.ok) return message(form, result.error, { status: result.status });
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "session.user_revoked",
      resourceType: "user",
      resourceId: form.data.userId,
      metadata: { revokedCount: result.revokedCount },
    });
    return message(form, result.message);
  },

  revokeClientSessions: async ({ request, cookies, setHeaders }) => {
    setNoStoreHeaders(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, revokeClientAdapter);
    if (!form.valid) return fail(400, { form });
    const result = await revokeOrganizationClientSessions(admin.organization.id, form.data.clientId);
    if (!result.ok) return message(form, result.error, { status: result.status });
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "session.client_revoked",
      resourceType: "client",
      resourceId: form.data.clientId,
      metadata: { revokedCount: result.revokedCount },
    });
    return message(form, result.message);
  },
};
