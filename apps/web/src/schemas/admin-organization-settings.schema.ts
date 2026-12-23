import * as v from "valibot";

export const AdminOrganizationRenameSchema = v.object({
  name: v.pipe(
    v.string(),
    v.trim(),
    v.minLength(2, "Organization name must be at least 2 characters."),
    v.maxLength(120, "Organization name must be 120 characters or fewer."),
  ),
});

export const TotpConfirmSchema = v.object({
  code: v.pipe(
    v.string(),
    v.trim(),
    v.regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app."),
  ),
});

export type AdminOrganizationRenameInput = v.InferOutput<typeof AdminOrganizationRenameSchema>;
export type TotpConfirmInput = v.InferOutput<typeof TotpConfirmSchema>;
