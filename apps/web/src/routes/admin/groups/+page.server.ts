import { fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import {
  AdminCreateGroupSchema,
  AdminDeleteGroupSchema,
  AdminGroupMemberSchema,
  AdminUpdateGroupSchema,
} from "#schemas/admin-group.schema";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  getAdminOrganizationSession,
  getAdminSession,
  requireOrganizationAdminSession,
} from "#server/admin-session";
import {
  addGroupMember,
  createOrganizationGroup,
  deleteOrganizationGroup,
  listOrganizationGroups,
  listOrganizationMemberOptions,
  removeGroupMember,
  updateOrganizationGroup,
} from "#server/services/admin-groups";
import { recordAuditEvent } from "#server/services/audit-log";
import type { Actions, PageServerLoad } from "./$types";

const createGroupAdapter = valibot(AdminCreateGroupSchema);
const updateGroupAdapter = valibot(AdminUpdateGroupSchema);
const deleteGroupAdapter = valibot(AdminDeleteGroupSchema);
const groupMemberAdapter = valibot(AdminGroupMemberSchema);

function setNoStoreHeaders(setHeaders: (headers: Record<string, string>) => void) {
  setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
}

export const load: PageServerLoad = async ({ request, cookies, setHeaders }) => {
  if (request.method === "GET") {
    setNoStoreHeaders(setHeaders);
  }
  const identity = await getAdminSession(cookies);
  if (!identity) redirect(303, "/admin/login");
  const admin = await getAdminOrganizationSession(
    cookies,
    cookies.get(ACTIVE_ORGANIZATION_COOKIE) ?? "",
  );
  if (!admin) redirect(303, "/admin");

  const [
    groups,
    members,
    createGroupForm,
    updateGroupForm,
    deleteGroupForm,
    addMemberForm,
    removeMemberForm,
  ] = await Promise.all([
    listOrganizationGroups(admin.organization.id),
    listOrganizationMemberOptions(admin.organization.id),
    superValidate(createGroupAdapter, { id: "admin-group-create" }),
    superValidate(updateGroupAdapter, { id: "admin-group-update" }),
    superValidate(deleteGroupAdapter, { id: "admin-group-delete" }),
    superValidate(groupMemberAdapter, { id: "admin-group-add-member" }),
    superValidate(groupMemberAdapter, { id: "admin-group-remove-member" }),
  ]);

  return {
    organization: admin.organization,
    groups,
    members,
    forms: {
      createGroup: createGroupForm,
      updateGroup: updateGroupForm,
      deleteGroup: deleteGroupForm,
      addMember: addMemberForm,
      removeMember: removeMemberForm,
    },
  };
};

export const actions: Actions = {
  createGroup: async ({ request, cookies, setHeaders }) => {
    setNoStoreHeaders(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, createGroupAdapter);
    if (!form.valid) return fail(400, { form });
    const result = await createOrganizationGroup(admin.organization.id, form.data);
    if (!result.ok) return message(form, result.error, { status: result.status });
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "group.created",
      resourceType: "group",
      resourceId: result.id ?? null,
      metadata: { name: form.data.name },
    });
    return message(form, result.message);
  },

  updateGroup: async ({ request, cookies, setHeaders }) => {
    setNoStoreHeaders(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, updateGroupAdapter);
    if (!form.valid) return fail(400, { form });
    const result = await updateOrganizationGroup(admin.organization.id, form.data);
    if (!result.ok) return message(form, result.error, { status: result.status });
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "group.updated",
      resourceType: "group",
      resourceId: form.data.groupId,
      metadata: { name: form.data.name },
    });
    return message(form, result.message);
  },

  deleteGroup: async ({ request, cookies, setHeaders }) => {
    setNoStoreHeaders(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, deleteGroupAdapter);
    if (!form.valid) return fail(400, { form });
    const result = await deleteOrganizationGroup(
      admin.organization.id,
      form.data.groupId,
      form.data.confirmation,
    );
    if (!result.ok) return message(form, result.error, { status: result.status });
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "group.deleted",
      resourceType: "group",
      resourceId: form.data.groupId,
      metadata: { name: form.data.confirmation },
    });
    return message(form, result.message);
  },

  addMember: async ({ request, cookies, setHeaders }) => {
    setNoStoreHeaders(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, groupMemberAdapter);
    if (!form.valid) return fail(400, { form });
    const result = await addGroupMember(
      admin.organization.id,
      form.data.groupId,
      form.data.membershipId,
    );
    if (!result.ok) return message(form, result.error, { status: result.status });
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "group.member_added",
      resourceType: "group",
      resourceId: form.data.groupId,
      metadata: { membershipId: form.data.membershipId },
    });
    return message(form, result.message);
  },

  removeMember: async ({ request, cookies, setHeaders }) => {
    setNoStoreHeaders(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, groupMemberAdapter);
    if (!form.valid) return fail(400, { form });
    const result = await removeGroupMember(
      admin.organization.id,
      form.data.groupId,
      form.data.membershipId,
    );
    if (!result.ok) return message(form, result.error, { status: result.status });
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "group.member_removed",
      resourceType: "group",
      resourceId: form.data.groupId,
      metadata: { membershipId: form.data.membershipId },
    });
    return message(form, result.message);
  },
};
