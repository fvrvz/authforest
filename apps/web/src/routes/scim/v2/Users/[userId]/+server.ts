import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "void/db";
import { organizationMemberships, refreshTokens, users } from "@schema";
import {
  authenticateScimRequest,
  scimError,
  scimJson,
  SCIM_USER_SCHEMA,
} from "#server/services/scim-auth";
import { recordAuditEvent } from "#server/services/audit-log";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ request, params }) => {
  const auth = await authenticateScimRequest(request);
  if (!auth.ok) return auth.response;

  const user = await db
    .select({
      id: users.id,
      username: users.username,
      email: users.email,
      firstName: users.firstName,
      lastName: users.lastName,
      status: organizationMemberships.status,
    })
    .from(organizationMemberships)
    .innerJoin(users, eq(users.id, organizationMemberships.userId))
    .where(
      and(
        eq(organizationMemberships.organizationId, auth.organizationId),
        eq(users.id, params.userId),
      ),
    )
    .get();

  if (!user) return scimError(404, "User not found in this organization.");
  return scimJson({
    schemas: [SCIM_USER_SCHEMA],
    id: user.id,
    userName: user.username,
    name: {
      givenName: user.firstName,
      familyName: user.lastName,
      formatted: `${user.firstName} ${user.lastName}`.trim() || user.username,
    },
    emails: [{ value: user.email, primary: true }],
    active: user.status === "active",
  });
};

export const DELETE: RequestHandler = async ({ request, params }) => {
  const auth = await authenticateScimRequest(request);
  if (!auth.ok) return auth.response;

  const deleted = await db
    .delete(organizationMemberships)
    .where(
      and(
        eq(organizationMemberships.organizationId, auth.organizationId),
        eq(organizationMemberships.userId, params.userId),
      ),
    )
    .returning({ id: organizationMemberships.id })
    .get();

  if (!deleted) return scimError(404, "User not found in this organization.");

  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date().toISOString() })
    .where(
      and(
        eq(refreshTokens.userId, params.userId),
        isNull(refreshTokens.revokedAt),
        sql`EXISTS (
          SELECT 1 FROM organization_clients
          WHERE organization_clients.client_id = refresh_tokens.client_id
            AND organization_clients.organization_id = ${auth.organizationId}
        )`,
      ),
    )
    .run();

  await recordAuditEvent({
    organizationId: auth.organizationId,
    actorId: null,
    action: "user.deleted",
    resourceType: "user",
    resourceId: params.userId,
    metadata: { source: "scim" },
  });

  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
};
