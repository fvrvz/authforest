import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "void/db";
import {
  organizationGroupMemberships,
  organizationGroupRoles,
  organizationGroups,
  organizationMemberships,
  organizationRoles,
  users,
} from "@schema";
import type { AdminCreateGroupInput, AdminUpdateGroupInput } from "#schemas/admin-group.schema";

export type AdminGroupSummary = {
  id: string;
  name: string;
  description: string;
  memberCount: number;
  membershipIds: string[];
  roleCount: number;
  roleIds: string[];
  createdAt: string;
  updatedAt: string;
};

export type AdminGroupRoleOption = {
  id: string;
  name: string;
  description: string;
};

export type AdminGroupMemberOption = {
  membershipId: string;
  userId: string;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
};

export type GroupServiceResult =
  | { readonly ok: true; readonly message: string; readonly id?: string }
  | { readonly ok: false; readonly status: 400 | 404 | 409; readonly error: string };

export async function listOrganizationGroups(organizationId: string): Promise<AdminGroupSummary[]> {
  const [groups, membershipLinks, roleLinks] = await Promise.all([
    db
      .select({
        id: organizationGroups.id,
        name: organizationGroups.name,
        description: organizationGroups.description,
        createdAt: organizationGroups.createdAt,
        updatedAt: organizationGroups.updatedAt,
        memberCount: sql<number>`(
          SELECT COUNT(*)
          FROM ${organizationGroupMemberships}
          WHERE ${organizationGroupMemberships.organizationId} = ${organizationId}
            AND ${organizationGroupMemberships.groupId} = ${organizationGroups.id}
        )`,
        roleCount: sql<number>`(
          SELECT COUNT(*)
          FROM ${organizationGroupRoles}
          WHERE ${organizationGroupRoles.organizationId} = ${organizationId}
            AND ${organizationGroupRoles.groupId} = ${organizationGroups.id}
        )`,
      })
      .from(organizationGroups)
      .where(eq(organizationGroups.organizationId, organizationId))
      .orderBy(organizationGroups.name),
    db
      .select({
        groupId: organizationGroupMemberships.groupId,
        membershipId: organizationGroupMemberships.membershipId,
      })
      .from(organizationGroupMemberships)
      .where(eq(organizationGroupMemberships.organizationId, organizationId)),
    db
      .select({
        groupId: organizationGroupRoles.groupId,
        roleId: organizationGroupRoles.roleId,
      })
      .from(organizationGroupRoles)
      .where(eq(organizationGroupRoles.organizationId, organizationId)),
  ]);

  const membersByGroup = new Map<string, string[]>();
  for (const link of membershipLinks) {
    const existing = membersByGroup.get(link.groupId) ?? [];
    existing.push(link.membershipId);
    membersByGroup.set(link.groupId, existing);
  }

  const rolesByGroup = new Map<string, string[]>();
  for (const link of roleLinks) {
    const existing = rolesByGroup.get(link.groupId) ?? [];
    existing.push(link.roleId);
    rolesByGroup.set(link.groupId, existing);
  }

  return groups.map((group) => ({
    ...group,
    membershipIds: membersByGroup.get(group.id) ?? [],
    roleIds: rolesByGroup.get(group.id) ?? [],
  }));
}

export async function listOrganizationRoleOptions(
  organizationId: string,
): Promise<AdminGroupRoleOption[]> {
  return db
    .select({
      id: organizationRoles.id,
      name: organizationRoles.name,
      description: organizationRoles.description,
    })
    .from(organizationRoles)
    .where(eq(organizationRoles.organizationId, organizationId))
    .orderBy(organizationRoles.name);
}

export async function listOrganizationMemberOptions(
  organizationId: string,
): Promise<AdminGroupMemberOption[]> {
  return db
    .select({
      membershipId: organizationMemberships.id,
      userId: users.id,
      username: users.username,
      email: users.email,
      firstName: users.firstName,
      lastName: users.lastName,
    })
    .from(organizationMemberships)
    .innerJoin(users, eq(organizationMemberships.userId, users.id))
    .where(
      and(
        eq(organizationMemberships.organizationId, organizationId),
        eq(organizationMemberships.status, "active"),
      ),
    )
    .orderBy(users.username);
}

export async function createOrganizationGroup(
  organizationId: string,
  input: AdminCreateGroupInput,
): Promise<GroupServiceResult> {
  const created = await db
    .insert(organizationGroups)
    .values({
      id: crypto.randomUUID(),
      organizationId,
      name: input.name,
      description: input.description,
    })
    .onConflictDoNothing()
    .returning({ id: organizationGroups.id })
    .get();

  if (!created) {
    return { ok: false, status: 409, error: "A group with that name already exists." };
  }
  return { ok: true, id: created.id, message: "Group created." };
}

export async function updateOrganizationGroup(
  organizationId: string,
  input: AdminUpdateGroupInput,
): Promise<GroupServiceResult> {
  const existing = await db
    .select({ id: organizationGroups.id })
    .from(organizationGroups)
    .where(
      and(
        eq(organizationGroups.id, input.groupId),
        eq(organizationGroups.organizationId, organizationId),
      ),
    )
    .get();

  if (!existing) {
    return { ok: false, status: 404, error: "Group not found in this organization." };
  }

  const duplicate = await db
    .select({ id: organizationGroups.id })
    .from(organizationGroups)
    .where(
      and(
        eq(organizationGroups.organizationId, organizationId),
        eq(organizationGroups.name, input.name),
        ne(organizationGroups.id, input.groupId),
      ),
    )
    .get();

  if (duplicate) {
    return { ok: false, status: 409, error: "That group name is already in use." };
  }

  await db
    .update(organizationGroups)
    .set({
      name: input.name,
      description: input.description,
      updatedAt: new Date().toISOString(),
    })
    .where(
      and(
        eq(organizationGroups.id, input.groupId),
        eq(organizationGroups.organizationId, organizationId),
      ),
    )
    .run();

  return { ok: true, id: input.groupId, message: "Group updated." };
}

export async function deleteOrganizationGroup(
  organizationId: string,
  groupId: string,
  confirmation: string,
): Promise<GroupServiceResult> {
  const existing = await db
    .select({ id: organizationGroups.id, name: organizationGroups.name })
    .from(organizationGroups)
    .where(
      and(
        eq(organizationGroups.id, groupId),
        eq(organizationGroups.organizationId, organizationId),
      ),
    )
    .get();

  if (!existing) {
    return { ok: false, status: 404, error: "Group not found in this organization." };
  }
  if (existing.name !== confirmation) {
    return { ok: false, status: 400, error: "Enter the exact group name to confirm deletion." };
  }

  await db
    .delete(organizationGroups)
    .where(
      and(
        eq(organizationGroups.id, groupId),
        eq(organizationGroups.organizationId, organizationId),
      ),
    )
    .run();

  return { ok: true, message: "Group deleted." };
}

export async function addGroupMember(
  organizationId: string,
  groupId: string,
  membershipId: string,
): Promise<GroupServiceResult> {
  const [group, membership] = await Promise.all([
    db
      .select({ id: organizationGroups.id })
      .from(organizationGroups)
      .where(
        and(
          eq(organizationGroups.id, groupId),
          eq(organizationGroups.organizationId, organizationId),
        ),
      )
      .get(),
    db
      .select({ id: organizationMemberships.id })
      .from(organizationMemberships)
      .where(
        and(
          eq(organizationMemberships.id, membershipId),
          eq(organizationMemberships.organizationId, organizationId),
          eq(organizationMemberships.status, "active"),
        ),
      )
      .get(),
  ]);

  if (!group) {
    return { ok: false, status: 404, error: "Group not found in this organization." };
  }
  if (!membership) {
    return { ok: false, status: 404, error: "Active member not found in this organization." };
  }

  const inserted = await db
    .insert(organizationGroupMemberships)
    .values({
      organizationId,
      groupId,
      membershipId,
    })
    .onConflictDoNothing()
    .returning({ groupId: organizationGroupMemberships.groupId })
    .get();

  if (!inserted) {
    return { ok: false, status: 409, error: "Member is already in this group." };
  }
  return { ok: true, message: "Member added to group." };
}

export async function removeGroupMember(
  organizationId: string,
  groupId: string,
  membershipId: string,
): Promise<GroupServiceResult> {
  const deleted = await db
    .delete(organizationGroupMemberships)
    .where(
      and(
        eq(organizationGroupMemberships.organizationId, organizationId),
        eq(organizationGroupMemberships.groupId, groupId),
        eq(organizationGroupMemberships.membershipId, membershipId),
      ),
    )
    .returning({ groupId: organizationGroupMemberships.groupId })
    .get();

  if (!deleted) {
    return { ok: false, status: 404, error: "Group membership not found." };
  }
  return { ok: true, message: "Member removed from group." };
}

export async function addGroupRole(
  organizationId: string,
  groupId: string,
  roleId: string,
): Promise<GroupServiceResult> {
  const [group, role] = await Promise.all([
    db
      .select({ id: organizationGroups.id })
      .from(organizationGroups)
      .where(
        and(
          eq(organizationGroups.id, groupId),
          eq(organizationGroups.organizationId, organizationId),
        ),
      )
      .get(),
    db
      .select({ id: organizationRoles.id })
      .from(organizationRoles)
      .where(
        and(
          eq(organizationRoles.id, roleId),
          eq(organizationRoles.organizationId, organizationId),
        ),
      )
      .get(),
  ]);

  if (!group) {
    return { ok: false, status: 404, error: "Group not found in this organization." };
  }
  if (!role) {
    return { ok: false, status: 404, error: "Role not found in this organization." };
  }

  const inserted = await db
    .insert(organizationGroupRoles)
    .values({
      organizationId,
      groupId,
      roleId,
    })
    .onConflictDoNothing()
    .returning({ groupId: organizationGroupRoles.groupId })
    .get();

  if (!inserted) {
    return { ok: false, status: 409, error: "Role is already mapped to this group." };
  }
  return { ok: true, message: "Role mapped to group." };
}

export async function removeGroupRole(
  organizationId: string,
  groupId: string,
  roleId: string,
): Promise<GroupServiceResult> {
  const deleted = await db
    .delete(organizationGroupRoles)
    .where(
      and(
        eq(organizationGroupRoles.organizationId, organizationId),
        eq(organizationGroupRoles.groupId, groupId),
        eq(organizationGroupRoles.roleId, roleId),
      ),
    )
    .returning({ groupId: organizationGroupRoles.groupId })
    .get();

  if (!deleted) {
    return { ok: false, status: 404, error: "Group role mapping not found." };
  }
  return { ok: true, message: "Role unmapped from group." };
}
