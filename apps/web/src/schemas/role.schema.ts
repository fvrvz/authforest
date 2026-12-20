import * as v from "valibot";

export const RoleSchema = v.object({
  name: v.pipe(
    v.string(),
    v.trim(),
    v.minLength(2, "Role name must be at least 2 characters"),
    v.maxLength(64),
  ),
  description: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(240)), ""),
});

export const UpdateRoleSchema = v.object({
  name: v.optional(v.pipe(v.string(), v.trim(), v.minLength(2), v.maxLength(64))),
  description: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(240))),
});

export type RoleInput = v.InferOutput<typeof RoleSchema>;
export type UpdateRoleInput = v.InferOutput<typeof UpdateRoleSchema>;
