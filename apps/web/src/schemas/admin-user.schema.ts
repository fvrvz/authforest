import * as v from "valibot";
import { RegisterSchema } from "#schemas/auth.schema";

const userId = v.pipe(v.string(), v.minLength(1), v.maxLength(128));
const roleId = v.pipe(v.string(), v.minLength(1), v.maxLength(128));

export const AdminCreateUserSchema = v.object({
  username: RegisterSchema.entries.username,
  email: RegisterSchema.entries.email,
  firstName: RegisterSchema.entries.firstName,
  lastName: RegisterSchema.entries.lastName,
});

export const AdminUpdateUserProfileSchema = v.object({
  userId,
  email: RegisterSchema.entries.email,
  firstName: RegisterSchema.entries.firstName,
  lastName: RegisterSchema.entries.lastName,
});

export const AdminUserRoleSchema = v.object({ userId, roleId });
export const AdminInviteUserSchema = v.object({ userId });

export const AdminDeleteUserSchema = v.object({
  userId,
  confirmation: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
});

export const AdminDeletePasskeySchema = v.object({
  passkeyId: v.pipe(v.string(), v.minLength(1), v.maxLength(2048)),
  confirmation: v.pipe(
    v.string(),
    v.check((value) => value === "REMOVE", "Enter REMOVE to confirm passkey removal."),
  ),
});

export const AdminCreateRoleSchema = v.object({
  name: v.pipe(v.string(), v.regex(/^[a-z][a-z0-9._-]{1,63}$/, "Enter a valid role name.")),
  description: v.optional(v.pipe(v.string(), v.maxLength(500)), ""),
});

export const AdminUpdateRoleSchema = v.object({
  roleId,
  name: v.pipe(v.string(), v.regex(/^[a-z][a-z0-9._-]{1,63}$/, "Enter a valid role name.")),
  description: v.optional(v.pipe(v.string(), v.maxLength(500)), ""),
});

export const AdminDeleteRoleSchema = v.object({
  roleId,
  confirmation: v.pipe(v.string(), v.minLength(1), v.maxLength(64)),
});

export type AdminCreateUserInput = v.InferOutput<typeof AdminCreateUserSchema>;
export type AdminUpdateUserProfileInput = v.InferOutput<typeof AdminUpdateUserProfileSchema>;
export type AdminUserRoleInput = v.InferOutput<typeof AdminUserRoleSchema>;
export type AdminInviteUserInput = v.InferOutput<typeof AdminInviteUserSchema>;
export type AdminDeleteUserInput = v.InferOutput<typeof AdminDeleteUserSchema>;
export type AdminDeletePasskeyInput = v.InferOutput<typeof AdminDeletePasskeySchema>;
export type AdminCreateRoleInput = v.InferOutput<typeof AdminCreateRoleSchema>;
export type AdminUpdateRoleInput = v.InferOutput<typeof AdminUpdateRoleSchema>;
export type AdminDeleteRoleInput = v.InferOutput<typeof AdminDeleteRoleSchema>;
