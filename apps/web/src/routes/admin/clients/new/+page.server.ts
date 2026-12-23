import { eq } from "drizzle-orm";
import { error, fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { db } from "void/db";
import { oauthClients, organizationClients } from "@schema";
import {
  getAdminOrganizationSession,
  getAdminSession,
  requireOrganizationAdminSession,
  ACTIVE_ORGANIZATION_COOKIE,
} from "#server/admin-session";
import { parseClientDetails, parseClientPublicKey } from "#server/services/admin-clients";
import { AdminClientRegistrationSchema } from "#schemas/admin-client.schema";
import { recordAuditEvent } from "#server/services/audit-log";
import type { Actions, PageServerLoad } from "./$types";

const registrationAdapter = valibot(AdminClientRegistrationSchema);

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

  const form = await superValidate(registrationAdapter, { id: "admin-client-register" });
  form.data.clientId = crypto.randomUUID();
  return { organization: admin.organization, form };
};

export const actions: Actions = {
  create: async ({ request, cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, registrationAdapter);
    if (!form.valid) {
      form.data.publicKey = "";
      return fail(400, { form });
    }
    const { clientType, password, passkey } = form.data;
    const publicJwk =
      clientType === "confidential" ? await parseClientPublicKey(form.data.publicKey) : null;
    const details = parseClientDetails(form.data);
    form.data.publicKey = "";
    if (!details) {
      return message(form, "Check the client ID, name, redirect URLs and scopes.", { status: 400 });
    }
    if (clientType === "confidential" && !publicJwk) {
      return message(
        form,
        "Confidential clients require a valid ES256 public JWK, not a private key.",
        { status: 400 },
      );
    }
    if (!password && !passkey) {
      return message(form, "Select at least one sign-in method.", { status: 400 });
    }

    const [created] = await db.batch([
      db
        .insert(oauthClients)
        .values({
          id: crypto.randomUUID(),
          ...details,
          clientType,
          clientPublicJwk: publicJwk,
          passwordLoginEnabled: password,
          passkeyLoginEnabled: passkey,
        })
        .onConflictDoNothing()
        .returning({ id: oauthClients.id }),
      db
        .insert(organizationClients)
        .values({
          clientId: details.clientId,
          organizationId: admin.organization.id,
        })
        .onConflictDoNothing(),
    ]);
    if (created.length === 0) {
      return message(form, "An application with that client ID already exists.", { status: 409 });
    }

    const assigned = await db
      .select({ organizationId: organizationClients.organizationId })
      .from(organizationClients)
      .where(eq(organizationClients.clientId, details.clientId))
      .get();
    if (assigned?.organizationId !== admin.organization.id) {
      error(500, "The application could not be assigned to an organization");
    }
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "client.created",
      resourceType: "client",
      resourceId: details.clientId,
      metadata: { clientType, clientName: details.clientName },
    });
    redirect(303, `/admin/clients/${encodeURIComponent(details.clientId)}?created=1`);
  },
};
