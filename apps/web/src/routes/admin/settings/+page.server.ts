import { eq } from "drizzle-orm";
import { fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { db } from "void/db";
import { organizations } from "@schema";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  getAdminOrganizationSession,
  getAdminSession,
  requireOrganizationAdminSession,
} from "#server/admin-session";
import {
  AdminOrganizationRenameSchema,
  TotpConfirmSchema,
} from "#schemas/admin-organization-settings.schema";
import { recordAuditEvent } from "#server/services/audit-log";
import {
  beginTotpEnrollment,
  confirmTotpEnrollment,
  disableTotp,
  getTotpStatus,
} from "#server/services/totp";
import type { Actions, PageServerLoad } from "./$types";

const renameAdapter = valibot(AdminOrganizationRenameSchema);
const totpConfirmAdapter = valibot(TotpConfirmSchema);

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

  const [form, totpConfirmForm, totpStatus] = await Promise.all([
    superValidate(renameAdapter, { id: "admin-organization-rename" }),
    superValidate(totpConfirmAdapter, { id: "admin-totp-confirm" }),
    getTotpStatus(admin.user.id),
  ]);
  form.data.name = admin.organization.name;

  return {
    organization: admin.organization,
    totpStatus,
    form,
    totpConfirmForm,
  };
};

export const actions: Actions = {
  rename: async ({ request, cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, renameAdapter);
    if (!form.valid) return fail(400, { form });

    const nextName = form.data.name.trim();
    const updated = await db
      .update(organizations)
      .set({
        name: nextName,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(organizations.id, admin.organization.id))
      .returning({ id: organizations.id })
      .get();
    if (!updated) {
      return message(form, "Organization not found.", { status: 404 });
    }

    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "organization.updated",
      resourceType: "organization",
      resourceId: admin.organization.id,
      metadata: {
        previousName: admin.organization.name,
        name: nextName,
      },
    });
    return message(form, "Organization name updated.");
  },

  beginTotp: async ({ cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const admin = await requireOrganizationAdminSession(cookies);
    const setup = await beginTotpEnrollment({
      userId: admin.user.id,
      accountName: admin.user.email || admin.user.username,
      issuer: "AuthForest",
    });
    return {
      totpSetup: setup,
    };
  },

  confirmTotp: async ({ request, cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, totpConfirmAdapter);
    if (!form.valid) return fail(400, { form });

    const result = await confirmTotpEnrollment(admin.user.id, form.data.code);
    if (!result.ok) {
      return message(form, result.error, { status: 400 });
    }

    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "mfa.totp_enabled",
      resourceType: "user",
      resourceId: admin.user.id,
    });
    return {
      form: { ...form, message: "Authenticator app enabled. Save your recovery codes now." },
      recoveryCodes: result.recoveryCodes,
    };
  },

  disableTotp: async ({ cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const admin = await requireOrganizationAdminSession(cookies);
    await disableTotp(admin.user.id);
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "mfa.totp_disabled",
      resourceType: "user",
      resourceId: admin.user.id,
    });
    return { totpDisabled: true };
  },
};
