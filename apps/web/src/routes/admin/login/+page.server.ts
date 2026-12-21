import { error, fail, redirect, type Cookies } from "@sveltejs/kit";
import { message, superValidate, type SuperValidated } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { LoginSchema, type LoginInput } from "#schemas/auth.schema";
import { PasskeyCredentialSubmissionSchema } from "#schemas/passkey.schema";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  getAdminIdentityForUser,
  getAdminOrganizations,
  getAdminSession,
  setActiveOrganizationCookie,
} from "#server/admin-session";
import { getUserByIdentifier } from "#server/auth-helpers";
import { consumeLoginRateLimit, consumePasskeyRateLimit } from "#server/auth-rate-limit";
import { createUiSession } from "#server/auth-state";
import {
  generateOpaqueToken,
  hashPassword,
  PASSKEY_ONLY_PASSWORD_HASH,
  verifyPassword,
} from "#server/crypto";
import { ensureSeeded } from "#server/seed";
import {
  consumePasskeyChallenge,
  createPasskeyChallenge,
  createPasskeyLoginOptions,
  verifyPasskeyLogin,
} from "#server/passkeys";
import type { Actions, PageServerLoad } from "./$types";

const sessionSeconds = 12 * 60 * 60;
const challengeContext = "authforest-admin-login";
const loginAdapter = valibot(LoginSchema);
const credentialAdapter = valibot(PasskeyCredentialSubmissionSchema);
let dummyHash: Promise<string> | undefined;

function loginMessage(form: SuperValidated<LoginInput>, text: string, status: 400 | 429) {
  form.data.password = "";
  return message(form, text, { status });
}

function clientAddress(address: string | null, url: URL): string {
  if (address) return address;
  if (import.meta.env.DEV && ["localhost", "127.0.0.1", "::1"].includes(url.hostname)) {
    return "local-development";
  }
  error(500, "Client address is unavailable");
}

async function finishLogin(userId: string, cookies: Cookies): Promise<never> {
  const identity = await getAdminIdentityForUser(userId);
  if (!identity) error(403, "Administrator access is required");
  const organizations = await getAdminOrganizations(identity);
  if (organizations.length === 0) error(403, "No active organization access is available");

  const sessionId = generateOpaqueToken();
  await createUiSession(
    sessionId,
    identity.user.id,
    identity.user.username,
    Date.now() + sessionSeconds * 1000,
  );
  cookies.set("af_session", sessionId, {
    httpOnly: true,
    secure: !import.meta.env.DEV,
    sameSite: "lax",
    path: "/",
    maxAge: sessionSeconds,
  });
  const activeOrganization = organizations.find(
    ({ slug }) => slug === cookies.get(ACTIVE_ORGANIZATION_COOKIE),
  );
  const defaultOrganization = activeOrganization ?? organizations[0];
  if (!defaultOrganization) error(403, "No active organization access is available");
  setActiveOrganizationCookie(cookies, defaultOrganization.slug);
  redirect(303, "/admin/overview");
}

export const load: PageServerLoad = async ({ request, cookies, setHeaders }) => {
  if (request.method === "GET") {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
  }
  if (await getAdminSession(cookies)) redirect(303, "/admin");
  return { adminLoginForm: await superValidate(loginAdapter) };
};

export const actions: Actions = {
  password: async ({ request, cookies, url, getClientAddress, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    await ensureSeeded();
    const form = await superValidate(request, loginAdapter);
    if (!form.valid) {
      form.data.password = "";
      return fail(400, { form });
    }
    const { username, password } = form.data;
    const limit = await consumeLoginRateLimit(username, clientAddress(getClientAddress(), url));
    if (limit.limited) {
      return loginMessage(form, "Too many sign-in attempts. Try again later.", 429);
    }
    const user = await getUserByIdentifier(username);
    const hasPassword = user && user.passwordHash !== PASSKEY_ONLY_PASSWORD_HASH;
    if (!hasPassword) {
      dummyHash ??= hashPassword(crypto.randomUUID()).catch((cause) => {
        dummyHash = undefined;
        throw cause;
      });
    }
    const hash = hasPassword ? user.passwordHash : await dummyHash;
    if (!hash || !(await verifyPassword(password, hash)) || !user || !hasPassword) {
      return loginMessage(form, "Invalid username or password.", 400);
    }
    return finishLogin(user.id, cookies);
  },
  passkeyOptions: async ({ url, cookies, getClientAddress, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    await ensureSeeded();
    const limit = await consumePasskeyRateLimit(clientAddress(getClientAddress(), url));
    if (limit.limited) return fail(429, { error: "Too many sign-in attempts. Try again later." });
    const options = await createPasskeyLoginOptions(url.toString());
    const session = await createPasskeyChallenge(
      "authentication",
      options.challenge,
      challengeContext,
    );
    cookies.set("af_admin_passkey", session, {
      httpOnly: true,
      secure: !import.meta.env.DEV,
      sameSite: "strict",
      path: "/admin/login",
      maxAge: 300,
    });
    return { options };
  },
  passkeyVerify: async ({ request, url, cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const form = await superValidate(request, credentialAdapter);
    if (!form.valid) {
      form.data.credential = "";
      return fail(400, { form });
    }
    const credential = form.data.credential;
    const session = cookies.get("af_admin_passkey");
    cookies.delete("af_admin_passkey", { path: "/admin/login" });
    if (!session) {
      form.data.credential = "";
      return message(form, "Passkey sign-in could not be completed.", { status: 400 });
    }
    const challenge = await consumePasskeyChallenge(session, "authentication", challengeContext);
    if (!challenge) {
      form.data.credential = "";
      return message(form, "Passkey sign-in expired. Try again.", { status: 400 });
    }
    const user = await verifyPasskeyLogin(credential, challenge.challenge, url.toString());
    if (!user) {
      form.data.credential = "";
      return message(form, "Passkey sign-in could not be completed.", { status: 400 });
    }
    return finishLogin(user.id, cookies);
  },
};
