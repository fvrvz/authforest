import { and, eq, sql } from "drizzle-orm";
import { error, fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { db } from "void/db";
import { oauthClients, organizationClients, refreshTokens } from "@schema";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  getAdminOrganizationSession,
  getAdminSession,
  requireOrganizationAdminSession,
} from "#server/admin-session";
import { parseClientDetails, parseClientPublicKey } from "#server/services/admin-clients";
import { parseRegisteredUris } from "#server/oidc-client-config";
import {
  AdminClientDeleteSchema,
  AdminClientDetailsSchema,
  AdminClientMethodsSchema,
  AdminClientPublicKeySchema,
  AdminClientRegistrationSchema,
} from "#schemas/admin-client.schema";
import type { Actions, PageServerLoad } from "./$types";

const registrationAdapter = valibot(AdminClientRegistrationSchema);
const detailsAdapter = valibot(AdminClientDetailsSchema);
const methodsAdapter = valibot(AdminClientMethodsSchema);
const publicKeyAdapter = valibot(AdminClientPublicKeySchema);
const deleteAdapter = valibot(AdminClientDeleteSchema);

export const load: PageServerLoad = async ({ request, cookies, setHeaders }) => {
  if (request.method === "GET") {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
  }
  const identity = await getAdminSession(cookies);
  if (!identity) redirect(303, "/admin/login");
  const context = await getAdminOrganizationSession(
    cookies,
    cookies.get(ACTIVE_ORGANIZATION_COOKIE) ?? "",
  );
  if (!context) redirect(303, "/admin");
  const clients = await db
    .select({
      clientId: oauthClients.clientId,
      clientName: oauthClients.clientName,
      clientType: oauthClients.clientType,
      clientPublicJwk: oauthClients.clientPublicJwk,
      redirectUrisJson: oauthClients.redirectUrisJson,
      postLogoutRedirectUrisJson: oauthClients.postLogoutRedirectUrisJson,
      scopes: oauthClients.scopes,
      grantTypes: oauthClients.grantTypes,
      passwordLoginEnabled: oauthClients.passwordLoginEnabled,
      passkeyLoginEnabled: oauthClients.passkeyLoginEnabled,
    })
    .from(oauthClients)
    .innerJoin(organizationClients, eq(organizationClients.clientId, oauthClients.clientId))
    .where(eq(organizationClients.organizationId, context.organization.id));
  const suggestedClientId = crypto.randomUUID();
  const [registrationForm, detailsForm, methodsForm, publicKeyForm, deleteForm] = await Promise.all(
    [
      superValidate(registrationAdapter, { id: "admin-client-register" }),
      superValidate(detailsAdapter, { id: "admin-client-details" }),
      superValidate(methodsAdapter, { id: "admin-client-methods" }),
      superValidate(publicKeyAdapter, { id: "admin-client-public-key" }),
      superValidate(deleteAdapter, { id: "admin-client-delete" }),
    ],
  );
  registrationForm.data.clientId = suggestedClientId;
  return {
    forms: {
      registration: registrationForm,
      details: detailsForm,
      methods: methodsForm,
      publicKey: publicKeyForm,
      deleteClient: deleteForm,
    },
    organization: context.organization,
    clients: clients.map((client) => {
      const redirectUris = parseRegisteredUris(client.redirectUrisJson);
      const logoutUris = parseRegisteredUris(client.postLogoutRedirectUrisJson);
      if (!redirectUris || !logoutUris)
        error(500, "OAuth client redirect URI configuration is invalid");
      return { ...client, redirectUris, logoutUris };
    }),
  };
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
    if (!details)
      return message(form, "Check the client ID, name, redirect URLs and scopes.", { status: 400 });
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
    const clientRowId = crypto.randomUUID();
    const [created] = await db.batch([
      db
        .insert(oauthClients)
        .values({
          id: clientRowId,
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
    if (created.length === 0)
      return message(form, "A client with that ID already exists.", { status: 409 });
    const assigned = await db
      .select({ organizationId: organizationClients.organizationId })
      .from(organizationClients)
      .where(eq(organizationClients.clientId, details.clientId))
      .get();
    if (assigned?.organizationId !== admin.organization.id)
      error(500, "The application could not be assigned to an organization");
    return message(form, "Application registered.");
  },
  details: async ({ request, cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, detailsAdapter);
    if (!form.valid) return fail(400, { form });
    const details = parseClientDetails(form.data);
    if (!details)
      return message(form, "Check the client name, redirect URLs and scopes.", { status: 400 });
    const updated = await db
      .update(oauthClients)
      .set({
        ...details,
        updatedAt: new Date().toISOString(),
      })
      .where(
        and(
          eq(oauthClients.clientId, details.clientId),
          sql`EXISTS (
            SELECT 1 FROM organization_clients
            WHERE organization_clients.client_id = oauth_clients.client_id
              AND organization_clients.organization_id = ${admin.organization.id}
          )`,
        ),
      )
      .returning({ id: oauthClients.id })
      .get();
    if (!updated) return message(form, "Client not found.", { status: 404 });
    return message(form, "Application settings saved.");
  },
  delete: async ({ request, cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, deleteAdapter);
    if (!form.valid) return fail(400, { form });
    const { clientId, confirmation } = form.data;
    if (confirmation !== clientId)
      return message(form, "Enter the client ID to confirm deletion.", { status: 400 });
    const [, deleted] = await db.batch([
      db.delete(refreshTokens).where(
        and(
          eq(refreshTokens.clientId, clientId),
          sql`EXISTS (
              SELECT 1 FROM organization_clients
              WHERE organization_clients.client_id = refresh_tokens.client_id
                AND organization_clients.organization_id = ${admin.organization.id}
            )`,
        ),
      ),
      db
        .delete(oauthClients)
        .where(
          and(
            eq(oauthClients.clientId, clientId),
            sql`EXISTS (
              SELECT 1 FROM organization_clients
              WHERE organization_clients.client_id = oauth_clients.client_id
                AND organization_clients.organization_id = ${admin.organization.id}
            )`,
          ),
        )
        .returning({ id: oauthClients.id }),
      db
        .delete(organizationClients)
        .where(
          and(
            eq(organizationClients.clientId, clientId),
            eq(organizationClients.organizationId, admin.organization.id),
          ),
        ),
    ]);
    if (deleted.length === 0) return message(form, "Client not found.", { status: 404 });
    return message(form, "Application deleted.");
  },
  update: async ({ request, cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, methodsAdapter);
    if (!form.valid) return fail(400, { form });
    const { clientId, password: passwordLoginEnabled, passkey: passkeyLoginEnabled } = form.data;
    if (!passwordLoginEnabled && !passkeyLoginEnabled) {
      return message(form, "Select at least one sign-in method.", { status: 400 });
    }
    const updated = await db
      .update(oauthClients)
      .set({
        passwordLoginEnabled,
        passkeyLoginEnabled,
        updatedAt: new Date().toISOString(),
      })
      .where(
        and(
          eq(oauthClients.clientId, clientId),
          sql`EXISTS (
            SELECT 1 FROM organization_clients
            WHERE organization_clients.client_id = oauth_clients.client_id
              AND organization_clients.organization_id = ${admin.organization.id}
          )`,
        ),
      )
      .returning({ id: oauthClients.id })
      .get();
    if (!updated) return message(form, "Client not found.", { status: 404 });
    return message(form, "Sign-in methods saved.");
  },
  publicKey: async ({ request, cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, publicKeyAdapter);
    if (!form.valid) {
      form.data.publicKey = "";
      return fail(400, { form });
    }
    const { clientId } = form.data;
    const publicJwk = await parseClientPublicKey(form.data.publicKey);
    form.data.publicKey = "";
    if (!publicJwk)
      return message(form, "Provide a valid ES256 public JWK, never a private key.", {
        status: 400,
      });
    const updated = await db
      .update(oauthClients)
      .set({
        clientPublicJwk: publicJwk,
        updatedAt: new Date().toISOString(),
      })
      .where(
        and(
          eq(oauthClients.clientId, clientId),
          eq(oauthClients.clientType, "confidential"),
          sql`EXISTS (
            SELECT 1 FROM organization_clients
            WHERE organization_clients.client_id = oauth_clients.client_id
              AND organization_clients.organization_id = ${admin.organization.id}
          )`,
        ),
      )
      .returning({ id: oauthClients.id })
      .get();
    if (!updated) return message(form, "Confidential client not found.", { status: 404 });
    return message(form, "Public key saved.");
  },
};
