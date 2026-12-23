import { and, eq } from "drizzle-orm";
import { db } from "void/db";
import { organizationIdentityProviders } from "@schema";
import type { AdminCreateIdpInput, AdminUpdateIdpInput } from "#schemas/admin-idp.schema";
import { encryptSecret } from "#server/secret-box";

export type AdminIdentityProviderSummary = {
  id: string;
  slug: string;
  name: string;
  issuerUrl: string;
  clientId: string;
  scopes: string;
  enabled: boolean;
  secretConfigured: boolean;
  createdAt: string;
  updatedAt: string;
};

export type IdpServiceResult =
  | { readonly ok: true; readonly message: string; readonly id?: string }
  | { readonly ok: false; readonly status: 400 | 404 | 409; readonly error: string };

export async function listOrganizationIdentityProviders(
  organizationId: string,
): Promise<AdminIdentityProviderSummary[]> {
  const rows = await db
    .select({
      id: organizationIdentityProviders.id,
      slug: organizationIdentityProviders.slug,
      name: organizationIdentityProviders.name,
      issuerUrl: organizationIdentityProviders.issuerUrl,
      clientId: organizationIdentityProviders.clientId,
      scopes: organizationIdentityProviders.scopes,
      enabled: organizationIdentityProviders.enabled,
      clientSecretEncrypted: organizationIdentityProviders.clientSecretEncrypted,
      createdAt: organizationIdentityProviders.createdAt,
      updatedAt: organizationIdentityProviders.updatedAt,
    })
    .from(organizationIdentityProviders)
    .where(eq(organizationIdentityProviders.organizationId, organizationId))
    .orderBy(organizationIdentityProviders.name);

  return rows.map(({ clientSecretEncrypted, ...rest }) => ({
    ...rest,
    secretConfigured: Boolean(clientSecretEncrypted),
  }));
}

export async function createOrganizationIdentityProvider(
  organizationId: string,
  input: AdminCreateIdpInput,
): Promise<IdpServiceResult> {
  const encryptedSecret = await encryptSecret(input.clientSecret);
  const created = await db
    .insert(organizationIdentityProviders)
    .values({
      id: crypto.randomUUID(),
      organizationId,
      slug: input.slug,
      name: input.name,
      issuerUrl: input.issuerUrl.replace(/\/+$/, ""),
      clientId: input.clientId,
      clientSecretEncrypted: encryptedSecret,
      scopes: input.scopes,
      enabled: input.enabled,
    })
    .onConflictDoNothing()
    .returning({ id: organizationIdentityProviders.id })
    .get();

  if (!created) {
    return { ok: false, status: 409, error: "An identity provider with that slug already exists." };
  }
  return { ok: true, id: created.id, message: "Identity provider added." };
}

export async function updateOrganizationIdentityProvider(
  organizationId: string,
  input: AdminUpdateIdpInput,
): Promise<IdpServiceResult> {
  const existing = await db
    .select({ id: organizationIdentityProviders.id })
    .from(organizationIdentityProviders)
    .where(
      and(
        eq(organizationIdentityProviders.id, input.providerId),
        eq(organizationIdentityProviders.organizationId, organizationId),
      ),
    )
    .get();

  if (!existing) {
    return { ok: false, status: 404, error: "Identity provider not found in this organization." };
  }

  const secretUpdate =
    input.clientSecret && input.clientSecret.length > 0
      ? { clientSecretEncrypted: await encryptSecret(input.clientSecret) }
      : {};

  await db
    .update(organizationIdentityProviders)
    .set({
      name: input.name,
      issuerUrl: input.issuerUrl.replace(/\/+$/, ""),
      clientId: input.clientId,
      scopes: input.scopes,
      enabled: input.enabled,
      updatedAt: new Date().toISOString(),
      ...secretUpdate,
    })
    .where(
      and(
        eq(organizationIdentityProviders.id, input.providerId),
        eq(organizationIdentityProviders.organizationId, organizationId),
      ),
    )
    .run();

  return { ok: true, id: input.providerId, message: "Identity provider updated." };
}

export async function deleteOrganizationIdentityProvider(
  organizationId: string,
  providerId: string,
): Promise<IdpServiceResult> {
  const deleted = await db
    .delete(organizationIdentityProviders)
    .where(
      and(
        eq(organizationIdentityProviders.id, providerId),
        eq(organizationIdentityProviders.organizationId, organizationId),
      ),
    )
    .returning({ id: organizationIdentityProviders.id })
    .get();

  if (!deleted) {
    return { ok: false, status: 404, error: "Identity provider not found in this organization." };
  }
  return { ok: true, message: "Identity provider removed." };
}
