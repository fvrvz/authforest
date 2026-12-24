import { eq } from "drizzle-orm";
import * as v from "valibot";
import { generateRegistrationOptions, verifyRegistrationResponse } from "@simplewebauthn/server";
import { db } from "void/db";
import { passkeys, users } from "@schema";
import { encodePasskeyBytes, passkeyRelyingParty } from "#server/passkeys";

const responseSchema = v.object({
  id: v.string(),
  rawId: v.string(),
  type: v.literal("public-key"),
  clientExtensionResults: v.object({}),
  response: v.object({
    clientDataJSON: v.string(),
    attestationObject: v.string(),
    transports: v.optional(v.array(v.string())),
  }),
});

export async function createPasskeyRegistrationOptions(
  user: typeof users.$inferSelect,
  requestUrl: string,
) {
  const { rpId } = passkeyRelyingParty(requestUrl);
  const credentials = await db.select({ id: passkeys.id, transports: passkeys.transportsJson })
    .from(passkeys).where(eq(passkeys.userId, user.id));
  const identifier = user.email || user.username;
  const fullName = `${user.firstName} ${user.lastName}`.trim();
  const displayName = fullName && fullName !== identifier ? `${fullName} (${identifier})` : identifier;
  return generateRegistrationOptions({
    rpName: "AuthForest",
    rpID: rpId,
    userID: new TextEncoder().encode(user.id),
    userName: identifier,
    userDisplayName: displayName,
    attestationType: "none",
    timeout: 120_000,
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
    excludeCredentials: credentials.map((credential) => ({
      id: credential.id,
      transports: v.parse(v.array(v.string()), JSON.parse(credential.transports)),
    })),
  });
}

export async function verifyPasskeyRegistration(
  responseText: string,
  expectedChallenge: string,
  requestUrl: string,
) {
  if (responseText.length > 32_768) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(responseText);
  } catch (cause) {
    if (cause instanceof SyntaxError) return null;
    throw cause;
  }
  const parsed = v.safeParse(responseSchema, raw);
  if (!parsed.success) return null;
  const { origin, rpId } = passkeyRelyingParty(requestUrl);
  try {
    const result = await verifyRegistrationResponse({
      response: parsed.output,
      expectedChallenge,
      expectedOrigin: origin,
      expectedRPID: rpId,
      requireUserVerification: true,
    });
    if (!result.verified) return null;
    const info = result.registrationInfo;
    return {
      id: info.credential.id,
      publicKey: encodePasskeyBytes(info.credential.publicKey),
      counter: info.credential.counter,
      transportsJson: JSON.stringify(info.credential.transports ?? []),
      deviceType: info.credentialDeviceType,
      backedUp: info.credentialBackedUp,
    };
  } catch {
    console.warn(JSON.stringify({ event: "passkey.registration_rejected" }));
    return null;
  }
}
