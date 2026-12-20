import * as v from "valibot";

export const RedirectUrisSchema = v.array(v.string());

export const AuthorizeQuerySchema = v.object({
  responseType: v.optional(v.pipe(v.string(), v.maxLength(32))),
  scope: v.optional(v.pipe(v.string(), v.maxLength(1024)), "openid"),
  state: v.optional(v.pipe(v.string(), v.maxLength(512))),
  nonce: v.optional(v.pipe(v.string(), v.maxLength(512))),
  codeChallenge: v.optional(v.pipe(v.string(), v.regex(/^[A-Za-z0-9_-]{43}$/))),
  codeChallengeMethod: v.optional(v.pipe(v.string(), v.maxLength(16))),
});

export const RegisterClientSchema = v.object({
  clientName: v.pipe(
    v.string(),
    v.trim(),
    v.minLength(2, "Application name is required"),
    v.maxLength(120),
  ),
  clientType: v.optional(v.picklist(["public", "confidential"]), "confidential"),
  redirectUris: v.pipe(
    v.string(),
    v.trim(),
    v.minLength(1, "At least one redirect URI is required"),
    v.transform((raw) =>
      raw
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item.length > 0),
    ),
    v.array(v.pipe(v.string(), v.url("Each redirect URI must be a valid URL"))),
    v.minLength(1, "At least one redirect URI is required"),
  ),
  scopes: v.optional(v.pipe(v.string(), v.trim(), v.minLength(1)), "openid profile email"),
});

export const RegisterClientApiSchema = v.object({
  clientName: v.optional(v.pipe(v.string(), v.trim(), v.minLength(2), v.maxLength(120))),
  client_name: v.optional(v.pipe(v.string(), v.trim(), v.minLength(2), v.maxLength(120))),
  clientType: v.optional(v.picklist(["public", "confidential"])),
  client_type: v.optional(v.picklist(["public", "confidential"])),
  redirectUris: v.optional(v.pipe(v.array(v.pipe(v.string(), v.trim(), v.url())), v.minLength(1))),
  redirect_uris: v.optional(v.pipe(v.array(v.pipe(v.string(), v.trim(), v.url())), v.minLength(1))),
  scopes: v.optional(v.pipe(v.string(), v.trim(), v.minLength(1))),
  grant_types: v.optional(v.pipe(v.string(), v.trim(), v.minLength(1))),
});

export const UpdateClientApiSchema = v.object({
  clientName: v.optional(v.pipe(v.string(), v.trim(), v.minLength(2), v.maxLength(120))),
  client_name: v.optional(v.pipe(v.string(), v.trim(), v.minLength(2), v.maxLength(120))),
  redirectUris: v.optional(v.pipe(v.array(v.pipe(v.string(), v.trim(), v.url())), v.minLength(1))),
  redirect_uris: v.optional(v.pipe(v.array(v.pipe(v.string(), v.trim(), v.url())), v.minLength(1))),
  scopes: v.optional(v.pipe(v.string(), v.trim(), v.minLength(1))),
});
