import { and, eq } from "drizzle-orm";
import { db } from "void/db";
import {
  organizationGroupMemberships,
  organizationGroupRoles,
  organizationGroups,
  organizationMembershipRoles,
  organizationMemberships,
  organizationRoles,
  organizations,
} from "@schema";

export const DEFAULT_ORGANIZATION_ID = "default-authforest";

export function defaultOrganizationMembershipId(userId: string): string {
  return `default-${userId}`;
}

export function defaultOrganizationRoleId(roleId: string): string {
  return `default-${roleId}`;
}

export async function getActiveOrganizationMembership(
  userId: string,
  organizationId: string,
): Promise<{
  readonly id: string;
  readonly roles: ReadonlyArray<string>;
  readonly groups: ReadonlyArray<string>;
} | null> {
  const rows = await db
    .select({
      id: organizationMemberships.id,
      roleName: organizationRoles.name,
    })
    .from(organizationMemberships)
    .innerJoin(organizations, eq(organizations.id, organizationMemberships.organizationId))
    .leftJoin(
      organizationMembershipRoles,
      and(
        eq(organizationMembershipRoles.membershipId, organizationMemberships.id),
        eq(organizationMembershipRoles.organizationId, organizationMemberships.organizationId),
      ),
    )
    .leftJoin(
      organizationRoles,
      and(
        eq(organizationRoles.id, organizationMembershipRoles.roleId),
        eq(organizationRoles.organizationId, organizationMembershipRoles.organizationId),
      ),
    )
    .where(
      and(
        eq(organizationMemberships.userId, userId),
        eq(organizationMemberships.organizationId, organizationId),
        eq(organizationMemberships.status, "active"),
        eq(organizations.status, "active"),
      ),
    );
  const membershipId = rows[0]?.id;
  if (!membershipId) return null;

  const [groupRows, groupRoleRows] = await Promise.all([
    db
      .select({ name: organizationGroups.name })
      .from(organizationGroupMemberships)
      .innerJoin(
        organizationGroups,
        and(
          eq(organizationGroups.id, organizationGroupMemberships.groupId),
          eq(organizationGroups.organizationId, organizationGroupMemberships.organizationId),
        ),
      )
      .where(
        and(
          eq(organizationGroupMemberships.organizationId, organizationId),
          eq(organizationGroupMemberships.membershipId, membershipId),
        ),
      )
      .orderBy(organizationGroups.name),
    db
      .select({ roleName: organizationRoles.name })
      .from(organizationGroupMemberships)
      .innerJoin(
        organizationGroupRoles,
        and(
          eq(organizationGroupRoles.groupId, organizationGroupMemberships.groupId),
          eq(organizationGroupRoles.organizationId, organizationGroupMemberships.organizationId),
        ),
      )
      .innerJoin(
        organizationRoles,
        and(
          eq(organizationRoles.id, organizationGroupRoles.roleId),
          eq(organizationRoles.organizationId, organizationGroupRoles.organizationId),
        ),
      )
      .where(
        and(
          eq(organizationGroupMemberships.organizationId, organizationId),
          eq(organizationGroupMemberships.membershipId, membershipId),
        ),
      ),
  ]);

  const effectiveRoles = [
    ...new Set([
      ...rows.flatMap((row) => (row.roleName ? [row.roleName] : [])),
      ...groupRoleRows.map((row) => row.roleName),
    ]),
  ].sort();

  return {
    id: membershipId,
    roles: effectiveRoles,
    groups: groupRows.map((row) => row.name),
  };
}
