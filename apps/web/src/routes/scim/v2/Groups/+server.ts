import { eq } from "drizzle-orm";
import { db } from "void/db";
import { organizationGroupMemberships, organizationGroups } from "@schema";
import {
  authenticateScimRequest,
  scimError,
  scimJson,
  SCIM_GROUP_SCHEMA,
  SCIM_LIST_SCHEMA,
} from "#server/services/scim-auth";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ request }) => {
  const auth = await authenticateScimRequest(request);
  if (!auth.ok) return auth.response;

  const [groups, links] = await Promise.all([
    db
      .select({ id: organizationGroups.id, name: organizationGroups.name })
      .from(organizationGroups)
      .where(eq(organizationGroups.organizationId, auth.organizationId))
      .orderBy(organizationGroups.name),
    db
      .select({
        groupId: organizationGroupMemberships.groupId,
        membershipId: organizationGroupMemberships.membershipId,
      })
      .from(organizationGroupMemberships)
      .where(eq(organizationGroupMemberships.organizationId, auth.organizationId)),
  ]);

  const membersByGroup = new Map<string, Array<{ value: string }>>();
  for (const link of links) {
    const list = membersByGroup.get(link.groupId) ?? [];
    list.push({ value: link.membershipId });
    membersByGroup.set(link.groupId, list);
  }

  return scimJson({
    schemas: [SCIM_LIST_SCHEMA],
    totalResults: groups.length,
    startIndex: 1,
    itemsPerPage: groups.length,
    Resources: groups.map((g) => ({
      schemas: [SCIM_GROUP_SCHEMA],
      id: g.id,
      displayName: g.name,
      members: membersByGroup.get(g.id) ?? [],
    })),
  });
};

export const POST: RequestHandler = async ({ request }) => {
  const auth = await authenticateScimRequest(request);
  if (!auth.ok) return auth.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return scimError(400, "Request body must be valid JSON.");
  }

  const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
  if (displayName.length < 2 || displayName.length > 64) {
    return scimError(400, "Group displayName must be between 2 and 64 characters.");
  }

  const created = await db
    .insert(organizationGroups)
    .values({
      id: crypto.randomUUID(),
      organizationId: auth.organizationId,
      name: displayName,
      description: "Provisioned via SCIM 2.0",
    })
    .onConflictDoNothing()
    .returning({ id: organizationGroups.id, name: organizationGroups.name })
    .get();

  if (!created) {
    return scimError(409, "A group with that displayName already exists.");
  }

  return scimJson(
    {
      schemas: [SCIM_GROUP_SCHEMA],
      id: created.id,
      displayName: created.name,
      members: [],
    },
    201,
  );
};
