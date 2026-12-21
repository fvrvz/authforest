import { and, eq, gt } from "drizzle-orm";
import * as v from "valibot";
import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import { db } from "void/db";
import { passkeyChallenges, passkeys, users } from "@schema";
import { generateOpaqueToken, hashOpaqueToken } from "#server/crypto";
import { resolveIssuer } from "#server/auth-helpers";

const authenticationResponseSchema = v.object({
  id: v.string(),
  rawId: v.string(),
  type: v.literal("public-key"),
  clientExtensionResults: v.object({}),
  response: v.object({
    clientDataJSON: v.string(),
    authenticatorData: v.string(),
    signature: v.string(),
    userHandle: v.optional(v.string()),
  }),
});

export function passkeyRelyingParty(requestUrl: string): { origin: string; rpId: string } {
  const origin = new URL(resolveIssuer(requestUrl));
  if (
    origin.origin !== new URL(requestUrl).origin ||
    (origin.protocol !== "https:" &&
      !(origin.protocol === "http:" && ["localhost", "127.0.0.1"].includes(origin.hostname)))
  ) {
    throw new Error("Passkey relying party origin is invalid");
  }
  return { origin: origin.origin, rpId: origin.hostname };
}

export function encodePasskeyBytes(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function decodePasskeyBytes(value: string): Uint8Array<ArrayBuffer> {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  return Uint8Array.from(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=")), c =>
    c.charCodeAt(0),
  );
}

export async function createPasskeyChallenge(
  purpose: "registration" | "authentication",
  challenge: string,
  context: string,
  userId: string | null = null,
): Promise<string> {
  const session = generateOpaqueToken();
  await db.insert(passkeyChallenges).values({
    sessionHash: await hashOpaqueToken(session),
    challenge,
    purpose,
    userId,
    contextHash: await hashOpaqueToken(context),
    expiresAt: Date.now() + 5 * 60_000,
  }).run();
  return session;
}

export async function consumePasskeyChallenge(
  session: string,
  purpose: "registration" | "authentication",
  context: string,
) {
  return db.delete(passkeyChallenges).where(and(
    eq(passkeyChallenges.sessionHash, await hashOpaqueToken(session)),
    eq(passkeyChallenges.purpose, purpose),
    eq(passkeyChallenges.contextHash, await hashOpaqueToken(context)),
    gt(passkeyChallenges.expiresAt, Date.now()),
  )).returning().get();
}

export async function createPasskeyLoginOptions(requestUrl: string) {
  const { rpId } = passkeyRelyingParty(requestUrl);
  return generateAuthenticationOptions({
    rpID: rpId,
    allowCredentials: [],
    userVerification: "required",
    timeout: 120_000,
  });
}

export async function verifyPasskeyLogin(
  responseText: string,
  expectedChallenge: string,
  requestUrl: string,
) {
  if (responseText.length > 16_384) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(responseText);
  } catch (cause) {
    if (cause instanceof SyntaxError) return null;
    throw cause;
  }
  const parsed = v.safeParse(authenticationResponseSchema, raw);
  if (!parsed.success) return null;
  const response = parsed.output;
  const record = await db.select({ passkey: passkeys, user: users })
    .from(passkeys).innerJoin(users, eq(users.id, passkeys.userId))
    .where(eq(passkeys.id, response.id)).get();
  if (!record) return null;
  if (
    response.response.userHandle &&
    response.response.userHandle !== encodePasskeyBytes(new TextEncoder().encode(record.user.id))
  ) return null;
  const transports: unknown = JSON.parse(record.passkey.transportsJson);
  const parsedTransports = v.parse(v.array(v.string()), transports);
  const { origin, rpId } = passkeyRelyingParty(requestUrl);
  let verified: Awaited<ReturnType<typeof verifyAuthenticationResponse>>;
  try {
    verified = await verifyAuthenticationResponse({
      response,
      expectedChallenge,
      expectedOrigin: origin,
      expectedRPID: rpId,
      requireUserVerification: true,
      credential: {
        id: record.passkey.id,
        publicKey: decodePasskeyBytes(record.passkey.publicKey),
        counter: record.passkey.counter,
        transports: parsedTransports,
      },
    });
  } catch (cause) {
    console.warn(JSON.stringify({ event: "passkey.authentication_rejected" }));
    return null;
  }
  if (!verified.verified) return null;
  const updated = await db.update(passkeys).set({
    counter: verified.authenticationInfo.newCounter,
    backedUp: verified.authenticationInfo.credentialBackedUp,
  }).where(and(
    eq(passkeys.id, record.passkey.id),
    eq(passkeys.counter, record.passkey.counter),
  )).returning({ id: passkeys.id }).get();
  return updated ? record.user : null;
}
