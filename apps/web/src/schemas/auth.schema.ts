import * as v from "valibot";

export const LoginSchema = v.object({
  username: v.pipe(
    v.string(),
    v.trim(),
    v.minLength(1, "Username or email is required"),
    v.maxLength(254, "Username or email is too long"),
  ),
  password: v.pipe(
    v.string(),
    v.minLength(1, "Password is required"),
    v.maxLength(1024, "Password is too long"),
  ),
});

export const AuthorizeLoginSchema = v.object({
  ...LoginSchema.entries,
  consent: v.optional(v.boolean(), false),
});

export const RegisterSchema = v.object({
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
});

export const RefreshTokenSchema = v.object({
  refresh_token: v.pipe(v.string(), v.minLength(1, "refresh_token is required")),
});

export const RequestResetSchema = v.object({
  email: v.pipe(v.string(), v.trim(), v.email("Enter a valid email address")),
});

export const ResetPasswordSchema = v.object({
  token: v.pipe(v.string(), v.minLength(1, "Reset token is required")),
  newPassword: v.pipe(
    v.string(),
    v.minLength(8, "Password must be at least 8 characters"),
    v.maxLength(128),
  ),
});

export type LoginInput = v.InferOutput<typeof LoginSchema>;
export type RegisterInput = v.InferOutput<typeof RegisterSchema>;
export type RequestResetInput = v.InferOutput<typeof RequestResetSchema>;
export type ResetPasswordInput = v.InferOutput<typeof ResetPasswordSchema>;
