import * as v from "valibot";

const idField = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(128));
const slugField = v.pipe(
  v.string(),
  v.trim(),
  v.toLowerCase(),
  v.minLength(2, "Slug must be at least 2 characters."),
  v.maxLength(48, "Slug must be 48 characters or fewer."),
  v.regex(/^[a-z0-9][a-z0-9-]{1,47}$/, "Use lowercase letters, numbers, and hyphens only."),
);
const httpsUrlField = v.pipe(
  v.string(),
  v.trim(),
  v.url("Enter a valid issuer URL."),
  v.check(
    (value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === "https:";
      } catch {
        return false;
      }
    },
    "Issuer URL must use https://.",
  ),
);

export const AdminCreateIdpSchema = v.object({
  slug: slugField,
  name: v.pipe(v.string(), v.trim(), v.minLength(2), v.maxLength(80)),
  issuerUrl: httpsUrlField,
  clientId: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(256)),
  clientSecret: v.pipe(v.string(), v.minLength(1, "Client secret is required."), v.maxLength(512)),
  scopes: v.optional(
    v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(256)),
    "openid profile email",
  ),
  enabled: v.optional(v.boolean(), true),
});

export const AdminUpdateIdpSchema = v.object({
  providerId: idField,
  name: v.pipe(v.string(), v.trim(), v.minLength(2), v.maxLength(80)),
  issuerUrl: httpsUrlField,
  clientId: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(256)),
  clientSecret: v.optional(v.pipe(v.string(), v.maxLength(512)), ""),
  scopes: v.optional(
    v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(256)),
    "openid profile email",
  ),
  enabled: v.optional(v.boolean(), true),
});

export const AdminDeleteIdpSchema = v.object({
  providerId: idField,
});

export type AdminCreateIdpInput = v.InferOutput<typeof AdminCreateIdpSchema>;
export type AdminUpdateIdpInput = v.InferOutput<typeof AdminUpdateIdpSchema>;
export type AdminDeleteIdpInput = v.InferOutput<typeof AdminDeleteIdpSchema>;
