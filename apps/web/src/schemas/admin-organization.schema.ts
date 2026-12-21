import * as v from "valibot";

export const AdminCreateOrganizationSchema = v.object({
  name: v.pipe(v.string(), v.trim(), v.minLength(2), v.maxLength(120)),
  slug: v.pipe(
    v.string(),
    v.trim(),
    v.toLowerCase(),
    v.regex(
      /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/,
      "Use lowercase letters, numbers, and internal hyphens only.",
    ),
  ),
});

export type AdminCreateOrganizationInput = v.InferOutput<typeof AdminCreateOrganizationSchema>;
