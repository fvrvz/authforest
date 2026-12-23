import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "void/db";
import { organizationScimTokens, organizations } from "@schema";
import { generateOpaqueToken, hashOpaqueToken } from "#server/crypto";

export const SCIM_CONTENT_TYPE = "application/scim+json; charset=utf-8";
export const SCIM_ERROR_SCHEMA = "urn:ietf:params:scim:api:messages:2.0:Error";
export const SCIM_LIST_SCHEMA = "urn:ietf:params:scim:api:messages:2.0:ListResponse";
export const SCIM_USER_SCHEMA = "urn:ietf:params:scim:schemas:core:2.0:User";
export const SCIM_GROUP_SCHEMA = "urn:ietf:params:scim:schemas:core:2.0:Group";

export function scimJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": SCIM_CONTENT_TYPE,
      "cache-control": "no-store",
    },
  });
}

export function scimError(status: number, detail: string): Response {
  return scimJson(
    {
      schemas: [SCIM_ERROR_SCHEMA],
      status: String(status),
      detail,
    },
    status,
  );
}

export async function authenticateScimRequest(
  request: Request,
): Promise<
  | { readonly ok: true; readonly organizationId: string; readonly tokenId: string }
  | { readonly ok: false; readonly response: Response }
> {
  const header = request.headers.get("authorization") ?? "";
  if (!header.toLowerCase().startsWith("bearer ")) {
    return { ok: false, response: scimError(401, "Missing SCIM bearer token.") };
  }
  const rawToken = header.slice(7).trim();
  if (!rawToken || rawToken.length > 256) {
    return { ok: false, response: scimError(401, "Invalid SCIM bearer token.") };
  }

  const tokenHash = await hashOpaqueToken(rawToken);
  const record = await db
    .select({
      id: organizationScimTokens.id,
      organizationId: organizationScimTokens.organizationId,
    })
    .from(organizationScimTokens)
    .innerJoin(organizations, eq(organizations.id, organizationScimTokens.organizationId))
    .where(
      and(
        eq(organizationScimTokens.tokenHash, tokenHash),
        isNull(organizationScimTokens.revokedAt),
        eq(organizations.status, "active"),
      ),
    )
    .get();

  if (!record) {
    return { ok: false, response: scimError(401, "Invalid or revoked SCIM bearer token.") };
  }

  await db
    .update(organizationScimTokens)
    .set({ lastUsedAt: new Date().toISOString() })
    .where(eq(organizationScimTokens.id, record.id))
    .run();

  return { ok: true, organizationId: record.organizationId, tokenId: record.id };
}

export async function listOrganizationScimTokens(organizationId: string) {
  return db
    .select({
      id: organizationScimTokens.id,
      name: organizationScimTokens.name,
      prefix: organizationScimTokens.prefix,
      lastUsedAt: organizationScimTokens.lastUsedAt,
      revokedAt: organizationScimTokens.revokedAt,
      createdAt: organizationScimTokens.createdAt,
    })
    .from(organizationScimTokens)
    .where(eq(organizationScimTokens.organizationId, organizationId))
    .orderBy(desc(organizationScimTokens.createdAt));
}

export async function createOrganizationScimToken(organizationId: string, name: string) {
  const rawToken = `afscim_${generateOpaqueToken()}`;
  const tokenHash = await hashOpaqueToken(rawToken);
  const id = crypto.randomUUID();
  const prefix = rawToken.slice(0, 14);

  await db
    .insert(organizationScimTokens)
    .values({
      id,
      organizationId,
      name: name.trim(),
      tokenHash,
      prefix,
    })
    .run();

  return { id, prefix, rawToken };
}

export async function revokeOrganizationScimToken(organizationId: string, tokenId: string) {
  const revoked = await db
    .update(organizationScimTokens)
    .set({ revokedAt: new Date().toISOString() })
    .where(
      and(
        eq(organizationScimTokens.id, tokenId),
        eq(organizationScimTokens.organizationId, organizationId),
        isNull(organizationScimTokens.revokedAt),
      ),
    )
    .returning({ id: organizationScimTokens.id })
    .get();
  return Boolean(revoked);
}
