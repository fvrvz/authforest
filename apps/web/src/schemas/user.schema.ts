import * as v from "valibot";

export const AdminCreateUserSchema = v.object({
  username: v.pipe(
    v.string(),
    v.trim(),
    v.minLength(3, "Username must be at least 3 characters"),
    v.maxLength(64),
  ),
  email: v.pipe(v.string(), v.trim(), v.email("Enter a valid email address"), v.maxLength(160)),
  password: v.pipe(
    v.string(),
    v.minLength(8, "Password must be at least 8 characters"),
    v.maxLength(128),
  ),
  firstName: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(80)), ""),
  lastName: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(80)), ""),
  roles: v.optional(v.array(v.pipe(v.string(), v.trim(), v.minLength(1))), ["user"]),
});

export const UpdateUserSchema = v.object({
  firstName: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(80))),
  lastName: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(80))),
  email: v.optional(v.pipe(v.string(), v.trim(), v.email(), v.maxLength(160))),
  roles: v.optional(v.array(v.pipe(v.string(), v.trim(), v.minLength(1)))),
});

export const UpdateMeSchema = v.object({
  firstName: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(80)), ""),
  lastName: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(80)), ""),
  avatarUrl: v.optional(
    v.union([
      v.pipe(v.string(), v.trim(), v.url("Enter a valid URL"), v.maxLength(500)),
      v.literal(""),
    ]),
    "",
  ),
});

export type AdminCreateUserInput = v.InferOutput<typeof AdminCreateUserSchema>;
export type UpdateUserInput = v.InferOutput<typeof UpdateUserSchema>;
export type UpdateMeInput = v.InferOutput<typeof UpdateMeSchema>;
