import { and, eq, gt, sql } from "drizzle-orm";
import { fail, type Cookies } from "@sveltejs/kit";
import { superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { db } from "void/db";
import { passkeyEnrollments, passkeys, users } from "@schema";
import {
  PasskeyCredentialSubmissionSchema,
  PasskeyEnrollmentStartSchema,
} from "#schemas/passkey.schema";
import { generateOpaqueToken, hashOpaqueToken } from "#server/crypto";
import { consumePasskeyRateLimit } from "#server/auth-rate-limit";
import { consumePasskeyChallenge, createPasskeyChallenge } from "#server/passkeys";
import {
  createPasskeyRegistrationOptions,
  verifyPasskeyRegistration,
} from "#server/passkey-registration";
import type { Actions, PageServerLoad } from "./$types";

const cookiePath = "/passkeys/enroll";
const enrollmentStartAdapter = valibot(PasskeyEnrollmentStartSchema);
const credentialAdapter = valibot(PasskeyCredentialSubmissionSchema);

async function getEnrollment(cookies: Cookies) {
  const session = cookies.get("af_passkey_enroll");
  if (!session) return null;
  const row = await db
    .select({ enrollment: passkeyEnrollments, user: users })
    .from(passkeyEnrollments)
    .innerJoin(users, eq(users.id, passkeyEnrollments.userId))
    .where(
      and(
        eq(passkeyEnrollments.tokenHash, await hashOpaqueToken(session)),
        gt(passkeyEnrollments.expiresAt, Date.now()),
      ),
    )
    .get();
  return row ? { ...row, session } : null;
}

export const load: PageServerLoad = async ({ cookies, setHeaders }) => {
  setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
  const enrollment = await getEnrollment(cookies);
  return { ready: !!enrollment, username: enrollment?.user.username };
};

export const actions: Actions = {
  start: async ({ request, cookies, getClientAddress, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const limit = await consumePasskeyRateLimit(getClientAddress());
    if (limit.limited) return fail(429, { error: "Too many attempts. Try again later." });
    const form = await superValidate(request, enrollmentStartAdapter);
    if (!form.valid) {
      form.data.token = "";
      return fail(400, { form });
    }
    const { token } = form.data;
    const tokenHash = await hashOpaqueToken(token);
    const session = generateOpaqueToken();
    const sessionHash = await hashOpaqueToken(session);
    const validToken = and(
      eq(passkeyEnrollments.tokenHash, tokenHash),
      gt(passkeyEnrollments.expiresAt, Date.now()),
    );
    const [enrollments] = await db.batch([
      db
        .insert(passkeyEnrollments)
        .select(
          db
            .select({
              tokenHash: sql<string>`${sessionHash}`.as("token_hash"),
              userId: passkeyEnrollments.userId,
              expiresAt: passkeyEnrollments.expiresAt,
            })
            .from(passkeyEnrollments)
            .where(validToken),
        )
        .returning(),
      db.delete(passkeyEnrollments).where(validToken),
    ]);
    const enrollment = enrollments[0];
    if (!enrollment) return fail(400, { error: "The enrollment link is invalid or expired." });
    cookies.set("af_passkey_enroll", session, {
      path: cookiePath,
      httpOnly: true,
      secure: !import.meta.env.DEV,
      sameSite: "strict",
      maxAge: Math.max(1, Math.floor((enrollment.expiresAt - Date.now()) / 1000)),
    });
    return { ready: true };
  },
  options: async ({ url, cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const enrollment = await getEnrollment(cookies);
    if (!enrollment) return fail(401, { error: "The enrollment session expired." });
    const options = await createPasskeyRegistrationOptions(enrollment.user, url.toString());
    const session = await createPasskeyChallenge(
      "registration",
      options.challenge,
      enrollment.session,
      enrollment.user.id,
    );
    cookies.set("af_passkey_registration", session, {
      path: cookiePath,
      httpOnly: true,
      secure: !import.meta.env.DEV,
      sameSite: "strict",
      maxAge: 300,
    });
    return { options };
  },
  verify: async ({ request, url, cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const enrollment = await getEnrollment(cookies);
    const challengeSession = cookies.get("af_passkey_registration");
    const form = await superValidate(request, credentialAdapter);
    if (!form.valid) {
      form.data.credential = "";
      return fail(400, { form });
    }
    const { credential: response } = form.data;
    if (!enrollment || !challengeSession) {
      return fail(400, { error: "Passkey registration could not be completed." });
    }
    cookies.delete("af_passkey_registration", { path: cookiePath });
    const challenge = await consumePasskeyChallenge(
      challengeSession,
      "registration",
      enrollment.session,
    );
    if (!challenge || challenge.userId !== enrollment.user.id) {
      return fail(400, { error: "Passkey registration expired. Try again." });
    }
    const credential = await verifyPasskeyRegistration(
      response,
      challenge.challenge,
      url.toString(),
    );
    if (!credential) return fail(400, { error: "Passkey registration could not be completed." });
    const validEnrollment = and(
      eq(passkeyEnrollments.tokenHash, await hashOpaqueToken(enrollment.session)),
      gt(passkeyEnrollments.expiresAt, Date.now()),
    );
    const [created] = await db.batch([
      db
        .insert(passkeys)
        .select(
          db
            .select({
              id: sql<string>`${credential.id}`.as("id"),
              userId: passkeyEnrollments.userId,
              publicKey: sql<string>`${credential.publicKey}`.as("public_key"),
              counter: sql<number>`${credential.counter}`.as("counter"),
              transportsJson: sql<string>`${credential.transportsJson}`.as("transports_json"),
              deviceType: sql<string>`${credential.deviceType}`.as("device_type"),
              backedUp: sql<boolean>`${credential.backedUp ? 1 : 0}`.as("backed_up"),
              createdAt: sql<string>`${new Date().toISOString()}`.as("created_at"),
            })
            .from(passkeyEnrollments)
            .where(validEnrollment),
        )
        .returning({ id: passkeys.id }),
      db.delete(passkeyEnrollments).where(validEnrollment),
    ]);
    if (created.length === 0) return fail(400, { error: "The enrollment session expired." });
    cookies.delete("af_passkey_enroll", { path: cookiePath });
    return { registered: true };
  },
};
