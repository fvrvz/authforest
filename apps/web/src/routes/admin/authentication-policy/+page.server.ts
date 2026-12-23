import { eq } from "drizzle-orm";
import { error, fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { db } from "void/db";
import { organizationAuthPolicies } from "@schema";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  getAdminOrganizationSession,
  getAdminSession,
  requireOrganizationAdminSession,
} from "#server/admin-session";
import { AdminAuthPolicySchema } from "#schemas/admin-auth-policy.schema";
import { recordAuditEvent } from "#server/services/audit-log";
import type { Actions, PageServerLoad } from "./$types";

const policyAdapter = valibot(AdminAuthPolicySchema);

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

  const policy = await db
    .select()
    .from(organizationAuthPolicies)
    .where(eq(organizationAuthPolicies.organizationId, admin.organization.id))
    .get();
  if (!policy) error(500, "Organization authentication policy is not configured");

  const form = await superValidate(policyAdapter, { id: "admin-authentication-policy" });
  form.data.passwordAllowed = policy.passwordAllowed;
  form.data.passkeyAllowed = policy.passkeyAllowed;
  form.data.requireVerifiedEmail = policy.requireVerifiedEmail;
  form.data.requireMfa = policy.requireMfa;
  form.data.sessionLifetimeHours = policy.sessionLifetimeHours;

  return { organization: admin.organization, form };
};

export const actions: Actions = {
  save: async ({ request, cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, policyAdapter);
    if (!form.valid) return fail(400, { form });

    if (!form.data.passwordAllowed && !form.data.passkeyAllowed) {
      return message(form, "Keep at least one sign-in method enabled.", { status: 400 });
    }

    const saved = await db
      .update(organizationAuthPolicies)
      .set({
        passwordAllowed: form.data.passwordAllowed,
        passkeyAllowed: form.data.passkeyAllowed,
        requireVerifiedEmail: form.data.requireVerifiedEmail,
        requireMfa: form.data.requireMfa,
        sessionLifetimeHours: form.data.sessionLifetimeHours,
        updatedAt: new Date().toISOString(),
        updatedBy: admin.user.id,
      })
      .where(eq(organizationAuthPolicies.organizationId, admin.organization.id))
      .returning({ organizationId: organizationAuthPolicies.organizationId })
      .get();
    if (!saved) error(500, "Organization authentication policy is not configured");

    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "auth_policy.updated",
      resourceType: "auth_policy",
      resourceId: admin.organization.id,
      metadata: {
        passwordAllowed: form.data.passwordAllowed,
        passkeyAllowed: form.data.passkeyAllowed,
        requireVerifiedEmail: form.data.requireVerifiedEmail,
        requireMfa: form.data.requireMfa,
        sessionLifetimeHours: form.data.sessionLifetimeHours,
      },
    });
    return message(form, "Authentication policy saved.");
  },
};
