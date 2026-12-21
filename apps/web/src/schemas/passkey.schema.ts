import * as v from "valibot";

export const PasskeyAuthenticationOptionsSchema = v.object({
  challenge: v.string(),
  rpId: v.string(),
  timeout: v.optional(v.number()),
  userVerification: v.optional(v.picklist(["required", "preferred", "discouraged"])),
  allowCredentials: v.optional(
    v.array(
      v.object({
        id: v.string(),
        type: v.literal("public-key"),
        transports: v.optional(v.array(v.picklist(["usb", "nfc", "ble", "internal", "hybrid"]))),
      }),
    ),
  ),
});

export const PasskeyEnrollmentStartSchema = v.object({
  token: v.pipe(
    v.string(),
    v.regex(/^[A-Za-z0-9_-]{43}$/, "The enrollment link is invalid or expired."),
  ),
});

export const PasskeyCredentialSubmissionSchema = v.object({
  credential: v.pipe(v.string(), v.minLength(1), v.maxLength(32_768)),
});

export const AuthorizePasskeyVerifySchema = v.object({
  credential: v.pipe(v.string(), v.minLength(1), v.maxLength(32_768)),
  consent: v.pipe(
    v.string(),
    v.check((value) => value === "true"),
  ),
});

export const PasskeyRegistrationOptionsSchema = v.object({
  challenge: v.string(),
  rp: v.object({ id: v.string(), name: v.string() }),
  user: v.object({ id: v.string(), name: v.string(), displayName: v.string() }),
  pubKeyCredParams: v.array(v.object({ type: v.literal("public-key"), alg: v.number() })),
  timeout: v.optional(v.number()),
  attestation: v.optional(v.picklist(["none", "direct", "indirect", "enterprise"])),
  excludeCredentials: v.optional(
    v.array(
      v.object({
        id: v.string(),
        type: v.literal("public-key"),
        transports: v.optional(v.array(v.string())),
      }),
    ),
  ),
  authenticatorSelection: v.optional(
    v.object({
      residentKey: v.optional(v.picklist(["required", "preferred", "discouraged"])),
      requireResidentKey: v.optional(v.boolean()),
      userVerification: v.optional(v.picklist(["required", "preferred", "discouraged"])),
    }),
  ),
});

export type AuthorizePasskeyVerifyInput = v.InferOutput<typeof AuthorizePasskeyVerifySchema>;
