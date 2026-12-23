import * as v from "valibot";

export const RequestPasswordResetSchema = v.object({
  email: v.pipe(
    v.string(),
    v.trim(),
    v.email("Enter a valid email address."),
    v.maxLength(254),
  ),
});

export const ResetPasswordSchema = v.object({
  token: v.pipe(v.string(), v.trim(), v.minLength(1, "Reset token is required."), v.maxLength(256)),
  password: v.pipe(
    v.string(),
    v.minLength(8, "Password must be at least 8 characters."),
    v.maxLength(256, "Password must be 256 characters or fewer."),
  ),
});

export type RequestPasswordResetInput = v.InferOutput<typeof RequestPasswordResetSchema>;
export type ResetPasswordInput = v.InferOutput<typeof ResetPasswordSchema>;
