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
  listActiveOrganizationSessions,
  revokeOrganizationClientSessions,
  revokeOrganizationSession,
  revokeOrganizationUserSessions,
} from "#server/services/admin-sessions";
import type { Actions, PageServerLoad } from "./$types";

const revokeSessionAdapter = valibot(AdminRevokeSessionSchema);
const revokeUserAdapter = valibot(AdminRevokeUserSessionsSchema);
const revokeClientAdapter = valibot(AdminRevokeClientSessionsSchema);

function setNoStoreHeaders(setHeaders: (headers: Record<string, string>) => void) {
  setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
}

export const load: PageServerLoad = async ({ request, cookies, setHeaders }) => {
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

  const [sessions, revokeSessionForm, revokeUserForm, revokeClientForm] = await Promise.all([
    listActiveOrganizationSessions(admin.organization.id),
    superValidate(revokeSessionAdapter, { id: "admin-session-revoke" }),
    superValidate(revokeUserAdapter, { id: "admin-session-revoke-user" }),
    superValidate(revokeClientAdapter, { id: "admin-session-revoke-client" }),
  ]);

  return {
    organization: admin.organization,
    sessions,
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
    return message(form, result.message);
  },

  revokeUserSessions: async ({ request, cookies, setHeaders }) => {
    setNoStoreHeaders(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, revokeUserAdapter);
    if (!form.valid) return fail(400, { form });
    const result = await revokeOrganizationUserSessions(admin.organization.id, form.data.userId);
    if (!result.ok) return message(form, result.error, { status: result.status });
    return message(form, result.message);
  },

  revokeClientSessions: async ({ request, cookies, setHeaders }) => {
    setNoStoreHeaders(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, revokeClientAdapter);
    if (!form.valid) return fail(400, { form });
    const result = await revokeOrganizationClientSessions(admin.organization.id, form.data.clientId);
    if (!result.ok) return message(form, result.error, { status: result.status });
    return message(form, result.message);
  },
};
