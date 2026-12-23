import * as v from "valibot";

export const AdminOrganizationRenameSchema = v.object({
  name: v.pipe(
    v.string(),
    v.trim(),
    v.minLength(2, "Organization name must be at least 2 characters."),
    v.maxLength(120, "Organization name must be 120 characters or fewer."),
  ),
});

export type AdminOrganizationRenameInput = v.InferOutput<typeof AdminOrganizationRenameSchema>;
