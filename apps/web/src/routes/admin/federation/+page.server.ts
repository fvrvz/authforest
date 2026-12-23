import { fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import {
  AdminCreateIdpSchema,
  AdminDeleteIdpSchema,
  AdminUpdateIdpSchema,
} from "#schemas/admin-idp.schema";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  getAdminOrganizationSession,
  getAdminSession,
  requireOrganizationAdminSession,
} from "#server/admin-session";
import {
  createOrganizationIdentityProvider,
  deleteOrganizationIdentityProvider,
  listOrganizationIdentityProviders,
  updateOrganizationIdentityProvider,
} from "#server/services/admin-identity-providers";
import { recordAuditEvent } from "#server/services/audit-log";
import type { Actions, PageServerLoad } from "./$types";

const createAdapter = valibot(AdminCreateIdpSchema);
const updateAdapter = valibot(AdminUpdateIdpSchema);
const deleteAdapter = valibot(AdminDeleteIdpSchema);

function setNoStoreHeaders(setHeaders: (headers: Record<string, string>) => void) {
  setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
}

export const load: PageServerLoad = async ({ request, url, cookies, setHeaders }) => {
  if (request.method === "GET") setNoStoreHeaders(setHeaders);
  const identity = await getAdminSession(cookies);
  if (!identity) redirect(303, "/admin/login");
  const admin = await getAdminOrganizationSession(
    cookies,
    cookies.get(ACTIVE_ORGANIZATION_COOKIE) ?? "",
  );
  if (!admin) redirect(303, "/admin");

  const [providers, createForm, updateForm, deleteForm] = await Promise.all([
    listOrganizationIdentityProviders(admin.organization.id),
    superValidate(createAdapter, { id: "admin-idp-create" }),
    superValidate(updateAdapter, { id: "admin-idp-update" }),
    superValidate(deleteAdapter, { id: "admin-idp-delete" }),
  ]);

  return {
    organization: admin.organization,
    providers,
    callbackUrl: `${url.origin}/oauth2/federation/callback`,
    forms: {
      create: createForm,
      update: updateForm,
      delete: deleteForm,
    },
  };
};

export const actions: Actions = {
  create: async ({ request, cookies, setHeaders }) => {
    setNoStoreHeaders(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, createAdapter);
    if (!form.valid) {
      form.data.clientSecret = "";
      return fail(400, { form });
    }
    const result = await createOrganizationIdentityProvider(admin.organization.id, form.data);
    form.data.clientSecret = "";
    if (!result.ok) return message(form, result.error, { status: result.status });
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "idp.created",
      resourceType: "identity_provider",
      resourceId: result.id ?? null,
      metadata: { slug: form.data.slug, name: form.data.name, enabled: form.data.enabled },
    });
    return message(form, result.message);
  },

  update: async ({ request, cookies, setHeaders }) => {
    setNoStoreHeaders(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, updateAdapter);
    if (!form.valid) {
      form.data.clientSecret = "";
      return fail(400, { form });
    }
    const result = await updateOrganizationIdentityProvider(admin.organization.id, form.data);
    const secretRotated = Boolean(form.data.clientSecret && form.data.clientSecret.length > 0);
    form.data.clientSecret = "";
    if (!result.ok) return message(form, result.error, { status: result.status });
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "idp.updated",
      resourceType: "identity_provider",
      resourceId: form.data.providerId,
      metadata: { name: form.data.name, enabled: form.data.enabled, secretRotated },
    });
    return message(form, result.message);
  },

  delete: async ({ request, cookies, setHeaders }) => {
    setNoStoreHeaders(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, deleteAdapter);
    if (!form.valid) return fail(400, { form });
    const result = await deleteOrganizationIdentityProvider(
      admin.organization.id,
      form.data.providerId,
    );
    if (!result.ok) return message(form, result.error, { status: result.status });
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "idp.deleted",
      resourceType: "identity_provider",
      resourceId: form.data.providerId,
    });
    return message(form, result.message);
  },
};
