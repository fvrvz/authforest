import * as v from "valibot";

const idField = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(128));
const groupNameField = v.pipe(
  v.string(),
  v.trim(),
  v.minLength(2, "Group name must be at least 2 characters."),
  v.maxLength(64, "Group name must be 64 characters or fewer."),
  v.regex(
    /^[a-zA-Z0-9][a-zA-Z0-9 ._-]{1,63}$/,
    "Use letters, numbers, spaces, dots, hyphens, or underscores.",
  ),
);
const descriptionField = v.optional(v.pipe(v.string(), v.trim(), v.maxLength(500)), "");

export const AdminCreateGroupSchema = v.object({
  name: groupNameField,
  description: descriptionField,
});

export const AdminUpdateGroupSchema = v.object({
  groupId: idField,
  name: groupNameField,
  description: descriptionField,
});

export const AdminDeleteGroupSchema = v.object({
  groupId: idField,
  confirmation: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(64)),
});

export const AdminGroupMemberSchema = v.object({
  groupId: idField,
  membershipId: idField,
});

export const AdminGroupRoleSchema = v.object({
  groupId: idField,
  roleId: idField,
});

export type AdminCreateGroupInput = v.InferOutput<typeof AdminCreateGroupSchema>;
export type AdminUpdateGroupInput = v.InferOutput<typeof AdminUpdateGroupSchema>;
export type AdminDeleteGroupInput = v.InferOutput<typeof AdminDeleteGroupSchema>;
export type AdminGroupMemberInput = v.InferOutput<typeof AdminGroupMemberSchema>;
export type AdminGroupRoleInput = v.InferOutput<typeof AdminGroupRoleSchema>;
