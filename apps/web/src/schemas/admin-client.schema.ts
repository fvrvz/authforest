import * as v from "valibot";

const clientId = v.pipe(
  v.string(),
  v.regex(/^[A-Za-z0-9._~-]{1,128}$/, "Enter a valid client ID."),
);
const clientName = v.pipe(
  v.string(),
  v.trim(),
  v.minLength(2, "Application name must be at least 2 characters."),
  v.maxLength(120),
);
const redirectUris = v.pipe(v.string(), v.minLength(1), v.maxLength(10_000));
const logoutUris = v.pipe(v.string(), v.maxLength(10_000));
const scopes = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(1024));

export const AdminClientRegistrationSchema = v.object({
  clientId,
  clientName,
  clientType: v.picklist(["public", "confidential"]),
  publicKey: v.pipe(v.string(), v.maxLength(4096)),
  redirectUris,
  logoutUris,
  scopes,
  refresh: v.optional(v.boolean(), false),
  password: v.optional(v.boolean(), true),
  passkey: v.optional(v.boolean(), false),
});

export const AdminClientDetailsSchema = v.object({
  clientId,
  clientName,
  redirectUris,
  logoutUris,
  scopes,
  refresh: v.optional(v.boolean(), false),
});

export const AdminClientMethodsSchema = v.object({
  clientId,
  password: v.optional(v.boolean(), false),
  passkey: v.optional(v.boolean(), false),
});

export const AdminClientPublicKeySchema = v.object({
  clientId,
  publicKey: v.pipe(v.string(), v.minLength(1), v.maxLength(4096)),
});

export const AdminClientSecretRotateSchema = v.object({
  clientId,
});

export const AdminClientDeleteSchema = v.object({
  clientId,
  confirmation: v.pipe(v.string(), v.minLength(1), v.maxLength(135)),
});

export type AdminClientRegistrationInput = v.InferOutput<typeof AdminClientRegistrationSchema>;
export type AdminClientDetailsInput = v.InferOutput<typeof AdminClientDetailsSchema>;
export type AdminClientMethodsInput = v.InferOutput<typeof AdminClientMethodsSchema>;
export type AdminClientPublicKeyInput = v.InferOutput<typeof AdminClientPublicKeySchema>;
export type AdminClientSecretRotateInput = v.InferOutput<typeof AdminClientSecretRotateSchema>;
export type AdminClientDeleteInput = v.InferOutput<typeof AdminClientDeleteSchema>;
