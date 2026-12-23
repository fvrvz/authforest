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
import { resolveIssuer } from "#server/auth-helpers";
import {
  AdminClientDeleteSchema,
  AdminClientDetailsSchema,
  AdminClientMethodsSchema,
  AdminClientPublicKeySchema,
  AdminClientSecretRotateSchema,
} from "#schemas/admin-client.schema";
import { generateClientSecret, hashClientSecret } from "#server/crypto";
import { recordAuditEvent } from "#server/services/audit-log";
import type { Actions, PageServerLoad } from "./$types";

const detailsAdapter = valibot(AdminClientDetailsSchema);
const methodsAdapter = valibot(AdminClientMethodsSchema);
const publicKeyAdapter = valibot(AdminClientPublicKeySchema);
const rotateSecretAdapter = valibot(AdminClientSecretRotateSchema);
const deleteAdapter = valibot(AdminClientDeleteSchema);

export const load: PageServerLoad = async ({ request, cookies, params, url, setHeaders }) => {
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

  const client = await db
    .select({
      clientId: oauthClients.clientId,
      clientName: oauthClients.clientName,
      clientType: oauthClients.clientType,
      clientSecretHash: oauthClients.clientSecretHash,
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
    .where(
      and(
        eq(oauthClients.clientId, params.clientId),
        eq(organizationClients.organizationId, admin.organization.id),
      ),
    )
    .get();
  if (!client) error(404, "Application not found");

  const redirectUris = parseRegisteredUris(client.redirectUrisJson);
  const logoutUris = parseRegisteredUris(client.postLogoutRedirectUrisJson);
  if (!redirectUris || !logoutUris) error(500, "OAuth client redirect URI configuration is invalid");
  const { clientPublicJwk, clientSecretHash, ...clientDetails } = client;
  const authMode: "public" | "private_key_jwt" | "client_secret" =
    client.clientType === "public"
      ? "public"
      : clientPublicJwk
        ? "private_key_jwt"
        : "client_secret";
  const secretConfigured =
    Boolean(clientSecretHash) && !clientSecretHash.startsWith("!");

  const [detailsForm, methodsForm, publicKeyForm, rotateSecretForm, deleteForm] =
    await Promise.all([
      superValidate(detailsAdapter, { id: `admin-client-details-${client.clientId}` }),
      superValidate(methodsAdapter, { id: `admin-client-methods-${client.clientId}` }),
      superValidate(publicKeyAdapter, { id: `admin-client-public-key-${client.clientId}` }),
      superValidate(rotateSecretAdapter, { id: `admin-client-rotate-secret-${client.clientId}` }),
      superValidate(deleteAdapter, { id: `admin-client-delete-${client.clientId}` }),
    ]);
  detailsForm.data.clientId = client.clientId;
  detailsForm.data.clientName = client.clientName;
  detailsForm.data.redirectUris = redirectUris.join("\n");
  detailsForm.data.logoutUris = logoutUris.join("\n");
  detailsForm.data.scopes = client.scopes;
  detailsForm.data.refresh = client.grantTypes.split(/\s+/).includes("refresh_token");
  methodsForm.data.clientId = client.clientId;
  methodsForm.data.password = client.passwordLoginEnabled;
  methodsForm.data.passkey = client.passkeyLoginEnabled;
  publicKeyForm.data.clientId = client.clientId;
  rotateSecretForm.data.clientId = client.clientId;
  deleteForm.data.clientId = client.clientId;

  return {
    organization: admin.organization,
    issuer: resolveIssuer(request.url),
    client: {
      ...clientDetails,
      redirectUris,
      logoutUris,
      authMode,
      publicKeyConfigured: Boolean(clientPublicJwk),
      secretConfigured,
    },
    forms: {
      details: detailsForm,
      methods: methodsForm,
      publicKey: publicKeyForm,
      rotateSecret: rotateSecretForm,
      deleteClient: deleteForm,
    },
    created: url.searchParams.get("created") === "1",
  };
};

export const actions: Actions = {
  details: async ({ request, cookies, params, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, detailsAdapter);
    if (!form.valid) return fail(400, { form });
    if (form.data.clientId !== params.clientId) {
      return message(form, "Client ID does not match this application.", { status: 400 });
    }
    const details = parseClientDetails(form.data);
    if (!details) {
      return message(form, "Check the client name, redirect URLs and scopes.", { status: 400 });
    }
    const updated = await db
      .update(oauthClients)
      .set({
        ...details,
        updatedAt: new Date().toISOString(),
      })
      .where(
        and(
          eq(oauthClients.clientId, params.clientId),
          sql`EXISTS (
            SELECT 1 FROM organization_clients
            WHERE organization_clients.client_id = oauth_clients.client_id
              AND organization_clients.organization_id = ${admin.organization.id}
          )`,
        ),
      )
      .returning({ id: oauthClients.id })
      .get();
    if (!updated) return message(form, "Application not found.", { status: 404 });
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "client.updated",
      resourceType: "client",
      resourceId: params.clientId,
      metadata: { clientName: details.clientName },
    });
    return message(form, "Application details saved.");
  },
  delete: async ({ request, cookies, params, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, deleteAdapter);
    if (!form.valid) return fail(400, { form });
    if (form.data.clientId !== params.clientId) {
      return message(form, "Client ID does not match this application.", { status: 400 });
    }
    if (form.data.confirmation !== `DELETE ${params.clientId}`) {
      return message(form, `Type DELETE ${params.clientId} to confirm deletion.`, { status: 400 });
    }

    const [, deleted] = await db.batch([
      db.delete(refreshTokens).where(
        and(
          eq(refreshTokens.clientId, params.clientId),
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
            eq(oauthClients.clientId, params.clientId),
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
            eq(organizationClients.clientId, params.clientId),
            eq(organizationClients.organizationId, admin.organization.id),
          ),
        ),
    ]);
    if (deleted.length === 0) return message(form, "Application not found.", { status: 404 });
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "client.deleted",
      resourceType: "client",
      resourceId: params.clientId,
    });
    redirect(303, "/admin/clients?deleted=1");
  },
  update: async ({ request, cookies, params, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, methodsAdapter);
    if (!form.valid) return fail(400, { form });
    if (form.data.clientId !== params.clientId) {
      return message(form, "Client ID does not match this application.", { status: 400 });
    }
    const { password: passwordLoginEnabled, passkey: passkeyLoginEnabled } = form.data;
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
          eq(oauthClients.clientId, params.clientId),
          sql`EXISTS (
            SELECT 1 FROM organization_clients
            WHERE organization_clients.client_id = oauth_clients.client_id
              AND organization_clients.organization_id = ${admin.organization.id}
          )`,
        ),
      )
      .returning({ id: oauthClients.id })
      .get();
    if (!updated) return message(form, "Application not found.", { status: 404 });
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "client.methods_updated",
      resourceType: "client",
      resourceId: params.clientId,
      metadata: { password: passwordLoginEnabled, passkey: passkeyLoginEnabled },
    });
    return message(form, "Sign-in methods saved.");
  },
  publicKey: async ({ request, cookies, params, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, publicKeyAdapter);
    if (!form.valid) {
      form.data.publicKey = "";
      return fail(400, { form });
    }
    if (form.data.clientId !== params.clientId) {
      form.data.publicKey = "";
      return message(form, "Client ID does not match this application.", { status: 400 });
    }
    const publicJwk = await parseClientPublicKey(form.data.publicKey);
    form.data.publicKey = "";
    if (!publicJwk) {
      return message(form, "Provide a valid ES256 public JWK, never a private key.", {
        status: 400,
      });
    }
    const updated = await db
      .update(oauthClients)
      .set({
        clientPublicJwk: publicJwk,
        updatedAt: new Date().toISOString(),
      })
      .where(
        and(
          eq(oauthClients.clientId, params.clientId),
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
    if (!updated) return message(form, "Confidential application not found.", { status: 404 });
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "client.public_key_rotated",
      resourceType: "client",
      resourceId: params.clientId,
    });
    return message(form, "Public key saved.");
  },
  rotateSecret: async ({ request, cookies, params, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, rotateSecretAdapter);
    if (!form.valid) return fail(400, { form });
    if (form.data.clientId !== params.clientId) {
      return message(form, "Client ID does not match this application.", { status: 400 });
    }
    const generatedSecret = generateClientSecret();
    const clientSecretHash = await hashClientSecret(generatedSecret);
    const updated = await db
      .update(oauthClients)
      .set({
        clientSecretHash,
        clientPublicJwk: null,
        updatedAt: new Date().toISOString(),
      })
      .where(
        and(
          eq(oauthClients.clientId, params.clientId),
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
    if (!updated) return message(form, "Confidential application not found.", { status: 404 });
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "client.secret_rotated",
      resourceType: "client",
      resourceId: params.clientId,
    });
    return {
      form: {
        ...form,
        message: "New client secret generated. Copy it now; it will not be shown again.",
      },
      generatedSecret,
    };
  },
};
