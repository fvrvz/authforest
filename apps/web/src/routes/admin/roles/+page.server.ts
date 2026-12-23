import { and, eq, ne, sql } from "drizzle-orm";
import { fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { db } from "void/db";
import { organizationMembershipRoles, organizationRoles } from "@schema";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  getAdminOrganizationSession,
  getAdminSession,
  requireOrganizationAdminSession,
} from "#server/admin-session";
import {
  AdminCreateRoleSchema,
  AdminDeleteRoleSchema,
  AdminUpdateRoleSchema,
} from "#schemas/admin-user.schema";
import { recordAuditEvent } from "#server/services/audit-log";
import type { Actions, PageServerLoad } from "./$types";

const createRoleAdapter = valibot(AdminCreateRoleSchema);
const deleteRoleAdapter = valibot(AdminDeleteRoleSchema);
const updateRoleAdapter = valibot(AdminUpdateRoleSchema);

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

  const [roles, createRoleForm, updateRoleForm, deleteRoleForm] = await Promise.all([
    db
      .select({
        id: organizationRoles.id,
        name: organizationRoles.name,
        description: organizationRoles.description,
        isSystem: organizationRoles.isSystem,
        assignedUsers: sql<number>`(
          SELECT COUNT(*)
          FROM ${organizationMembershipRoles}
          WHERE ${organizationMembershipRoles.organizationId} = ${admin.organization.id}
            AND ${organizationMembershipRoles.roleId} = ${organizationRoles.id}
        )`,
      })
      .from(organizationRoles)
      .where(eq(organizationRoles.organizationId, admin.organization.id))
      .orderBy(organizationRoles.name),
    superValidate(createRoleAdapter, { id: "admin-role-create" }),
    superValidate(updateRoleAdapter, { id: "admin-role-update" }),
    superValidate(deleteRoleAdapter, { id: "admin-role-delete" }),
  ]);

  return {
    organization: admin.organization,
    roles,
    forms: { createRole: createRoleForm, updateRole: updateRoleForm, deleteRole: deleteRoleForm },
  };
};

function headers(setHeaders: (headers: Record<string, string>) => void) {
  setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
}

export const actions: Actions = {
  createRole: async ({ request, cookies, setHeaders }) => {
    headers(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, createRoleAdapter);
    if (!form.valid) return fail(400, { form });
    const { name, description } = form.data;
    const created = await db
      .insert(organizationRoles)
      .values({
        id: crypto.randomUUID(),
        organizationId: admin.organization.id,
        name,
        description: description.trim(),
      })
      .onConflictDoNothing()
      .returning({ id: organizationRoles.id })
      .get();
    if (!created) return message(form, "That role already exists.", { status: 409 });
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "role.created",
      resourceType: "role",
      resourceId: created.id,
      metadata: { name },
    });
    return message(form, "Role created.");
  },
  updateRole: async ({ request, cookies, setHeaders }) => {
    headers(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, updateRoleAdapter);
    if (!form.valid) return fail(400, { form });
    const { roleId, name, description } = form.data;
    const role = await db
      .select({
        id: organizationRoles.id,
        name: organizationRoles.name,
        isSystem: organizationRoles.isSystem,
      })
      .from(organizationRoles)
      .where(
        and(
          eq(organizationRoles.id, roleId),
          eq(organizationRoles.organizationId, admin.organization.id),
        ),
      )
      .get();
    if (!role || role.isSystem || ["admin", "user"].includes(role.name)) {
      return message(form, "Built-in roles cannot be edited; the custom role was not found.", {
        status: 404,
      });
    }
    const duplicate = await db
      .select({ id: organizationRoles.id })
      .from(organizationRoles)
      .where(
        and(
          eq(organizationRoles.organizationId, admin.organization.id),
          eq(organizationRoles.name, name),
          ne(organizationRoles.id, roleId),
        ),
      )
      .get();
    if (duplicate) return message(form, "That role name is already in use.", { status: 409 });
    await db
      .update(organizationRoles)
      .set({ name, description: description.trim(), updatedAt: new Date().toISOString() })
      .where(
        and(
          eq(organizationRoles.id, roleId),
          eq(organizationRoles.organizationId, admin.organization.id),
          eq(organizationRoles.isSystem, false),
        ),
      )
      .run();
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "role.updated",
      resourceType: "role",
      resourceId: roleId,
      metadata: { name },
    });
    return message(form, "Role updated.");
  },
  deleteRole: async ({ request, cookies, setHeaders }) => {
    headers(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, deleteRoleAdapter);
    if (!form.valid) return fail(400, { form });
    const { roleId, confirmation } = form.data;
    const role = await db
      .select({ name: organizationRoles.name })
      .from(organizationRoles)
      .where(
        and(
          eq(organizationRoles.id, roleId),
          eq(organizationRoles.organizationId, admin.organization.id),
        ),
      )
      .get();
    if (!role || role.name !== confirmation || ["admin", "user"].includes(role.name)) {
      return message(form, "System roles cannot be deleted; enter the correct role name.", {
        status: 400,
      });
    }
    const deleted = await db
      .delete(organizationRoles)
      .where(
        and(
          eq(organizationRoles.id, roleId),
          eq(organizationRoles.organizationId, admin.organization.id),
          sql`NOT EXISTS (
            SELECT 1 FROM organization_membership_roles
            WHERE organization_membership_roles.organization_id = ${admin.organization.id}
              AND organization_membership_roles.role_id = ${roleId}
          )`,
        ),
      )
      .returning({ id: organizationRoles.id })
      .get();
    if (!deleted) {
      return message(form, "Remove all role assignments before deleting this role.", {
        status: 400,
      });
    }
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "role.deleted",
      resourceType: "role",
      resourceId: roleId,
      metadata: { name: confirmation },
    });
    return message(form, "Role deleted.");
  },
};
