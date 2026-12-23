import { fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import {
  AdminCreateWebhookSchema,
  AdminWebhookIdSchema,
  WEBHOOK_EVENTS,
} from "#schemas/admin-webhook.schema";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  getAdminOrganizationSession,
  getAdminSession,
  requireOrganizationAdminSession,
} from "#server/admin-session";
import { recordAuditEvent } from "#server/services/audit-log";
import {
  createOrganizationWebhook,
  deleteOrganizationWebhook,
  listOrganizationWebhooks,
  toggleOrganizationWebhook,
} from "#server/services/webhooks";
import type { Actions, PageServerLoad } from "./$types";

const createAdapter = valibot(AdminCreateWebhookSchema);
const idAdapter = valibot(AdminWebhookIdSchema);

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

  const [webhooks, createForm] = await Promise.all([
    listOrganizationWebhooks(admin.organization.id),
    superValidate(createAdapter, { id: "admin-webhook-create" }),
  ]);

  return {
    organization: admin.organization,
    webhooks,
    availableEvents: [...WEBHOOK_EVENTS],
    createForm,
  };
};

export const actions: Actions = {
  create: async ({ request, cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, createAdapter);
    if (!form.valid) return fail(400, { form });

    const result = await createOrganizationWebhook(admin.organization.id, form.data);
    if (!result.ok) {
      return message(form, result.error, { status: 400 });
    }
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "webhook.created",
      resourceType: "webhook",
      resourceId: result.id,
      metadata: { name: form.data.name },
    });
    return {
      form: { ...form, message: "Webhook created. Copy its signing secret now." },
      signingSecret: result.signingSecret,
    };
  },

  toggle: async ({ request, cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, idAdapter);
    if (!form.valid) return fail(400, { form });
    await toggleOrganizationWebhook(admin.organization.id, form.data.webhookId);
    return { toggled: true };
  },

  delete: async ({ request, cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, idAdapter);
    if (!form.valid) return fail(400, { form });
    await deleteOrganizationWebhook(admin.organization.id, form.data.webhookId);
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "webhook.deleted",
      resourceType: "webhook",
      resourceId: form.data.webhookId,
    });
    return { deleted: true };
  },
};
