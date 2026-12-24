import { and, eq } from "drizzle-orm";
import { error, fail, redirect, type Cookies } from "@sveltejs/kit";
import type { Actions, PageServerLoad } from "./$types";
import * as v from "valibot";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { db } from "void/db";
import {
  oauthClients,
  organizationAuthPolicies,
  organizationClients,
  organizationIdentityProviders,
  organizations,
  users,
} from "@schema";
import { AuthorizeQuerySchema, RedirectUrisSchema } from "#schemas/oauth.schema";
import { AuthorizeLoginSchema } from "#schemas/auth.schema";
import { AuthorizePasskeyVerifySchema } from "#schemas/passkey.schema";
import { consumeLoginRateLimit, consumePasskeyRateLimit } from "#server/auth-rate-limit";
import { createUiSession, getUiSession, storeAuthorizationCode } from "#server/auth-state";
import {
  buildAuthorizationCodeRedirect,
  buildAuthorizationErrorRedirect,
  isSafeRedirectUri,
  readSingleQueryParameter,
} from "#server/oidc-authorize";
import {
  generateOpaqueToken,
  hashPassword,
  needsPasswordRehash,
  PASSKEY_ONLY_PASSWORD_HASH,
  verifyPassword,
} from "#server/crypto";
import { getUserByIdentifier } from "#server/auth-helpers";
import { ensureSeeded } from "#server/seed";
import { getActiveOrganizationMembership } from "#server/tenancy";
import {
  consumePasskeyChallenge,
  createPasskeyChallenge,
  createPasskeyLoginOptions,
  verifyPasskeyLogin,
} from "#server/passkeys";

const loginAdapter = valibot(AuthorizeLoginSchema);
const passkeyVerifyAdapter = valibot(AuthorizePasskeyVerifySchema);
const authorizationCodeLifetimeMs = 5 * 60 * 1000;
const supportedScopes = new Set(["openid", "profile", "email", "offline_access", "profile:write"]);
let dummyPasswordHashPromise: Promise<string> | undefined;

interface AuthorizationContext {
  readonly clientId: string;
  readonly clientName: string;
  readonly organizationId: string;
  readonly organizationSlug: string;
  readonly redirectUri: string;
  readonly scope: string;
  readonly scopes: ReadonlyArray<string>;
  readonly state?: string;
  readonly nonce?: string;
  readonly codeChallenge?: string;
  readonly codeChallengeMethod?: string;
  readonly passwordLoginEnabled: boolean;
  readonly passkeyLoginEnabled: boolean;
  readonly requireVerifiedEmail: boolean;
  readonly sessionLifetimeSeconds: number;
}

function oauthErrorRedirect(
  redirectUri: string,
  code: string,
  description: string,
  state?: string,
): never {
  redirect(303, buildAuthorizationErrorRedirect(redirectUri, code, description, state), {
    external: true,
  });
}

function safeStoredRedirectUris(value: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    error(500, "OAuth client redirect URI configuration is invalid");
  }

  const result = v.safeParse(RedirectUrisSchema, parsed);
  if (!result.success || result.output.some((uri) => !isSafeRedirectUri(uri))) {
    error(500, "OAuth client redirect URI configuration is invalid");
  }
  return result.output;
}

async function getAuthorizationContext(url: URL): Promise<AuthorizationContext> {
  const clientIdParam = readSingleQueryParameter(url, "client_id");
  const redirectUriParam = readSingleQueryParameter(url, "redirect_uri");
  if (
    !clientIdParam.ok ||
    !redirectUriParam.ok ||
    !clientIdParam.value ||
    !redirectUriParam.value ||
    clientIdParam.value.length > 256 ||
    redirectUriParam.value.length > 2048
  ) {
    error(400, "Invalid authorization request");
  }

  await ensureSeeded();

  const clientRecord = await db
    .select({
      client: oauthClients,
      organizationId: organizationClients.organizationId,
      organizationSlug: organizations.slug,
      policy: organizationAuthPolicies,
    })
    .from(oauthClients)
    .innerJoin(organizationClients, eq(organizationClients.clientId, oauthClients.clientId))
    .innerJoin(organizations, eq(organizations.id, organizationClients.organizationId))
    .leftJoin(
      organizationAuthPolicies,
      eq(organizationAuthPolicies.organizationId, organizationClients.organizationId),
    )
    .where(and(eq(oauthClients.clientId, clientIdParam.value), eq(organizations.status, "active")))
    .get();
  if (!clientRecord) {
    error(400, "Unknown client_id");
  }
  const { client, organizationId, organizationSlug, policy } = clientRecord;
  if (!policy) error(500, "Organization authentication policy is not configured");
  if (policy.requireMfa) error(503, "This organization requires an unavailable MFA method");

  const redirectUri = redirectUriParam.value;
  const registeredRedirectUris = safeStoredRedirectUris(client.redirectUrisJson);
  if (!isSafeRedirectUri(redirectUri) || !registeredRedirectUris.includes(redirectUri)) {
    error(400, "Invalid redirect_uri");
  }

  const stateParam = readSingleQueryParameter(url, "state");
  const safeState =
    stateParam.ok && stateParam.value !== undefined && stateParam.value.length <= 512
      ? stateParam.value
      : undefined;
  const queryNames = [
    "response_type",
    "scope",
    "state",
    "nonce",
    "code_challenge",
    "code_challenge_method",
  ] as const;
  const raw: Record<string, string | undefined> = {};
  for (const name of queryNames) {
    const parameter = readSingleQueryParameter(url, name);
    if (!parameter.ok) {
      oauthErrorRedirect(
        redirectUri,
        "invalid_request",
        "Authorization parameters must not be repeated",
        safeState,
      );
    }
    const key = name.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
    raw[key] = parameter.value;
  }

  const parsed = v.safeParse(AuthorizeQuerySchema, raw);
  if (!parsed.success) {
    oauthErrorRedirect(
      redirectUri,
      "invalid_request",
      "Invalid authorization parameters",
      safeState,
    );
  }

  const request = parsed.output;
  if (!request.responseType) {
    oauthErrorRedirect(redirectUri, "invalid_request", "response_type is required", request.state);
  }
  if (request.responseType !== "code") {
    oauthErrorRedirect(
      redirectUri,
      "unsupported_response_type",
      "Only the authorization code response type is supported",
      request.state,
    );
  }

  const grantTypes = client.grantTypes.split(/\s+/).filter(Boolean);
  if (!grantTypes.includes("authorization_code")) {
    oauthErrorRedirect(
      redirectUri,
      "unauthorized_client",
      "This client is not allowed to use the authorization code grant",
      request.state,
    );
  }

  const scopes = request.scope.trim().split(/\s+/).filter(Boolean);
  const clientScopes = new Set(client.scopes.split(/\s+/).filter(Boolean));
  if (
    scopes.length === 0 ||
    new Set(scopes).size !== scopes.length ||
    !scopes.includes("openid") ||
    scopes.some((scope) => !supportedScopes.has(scope) || !clientScopes.has(scope)) ||
    (scopes.includes("offline_access") && !grantTypes.includes("refresh_token"))
  ) {
    oauthErrorRedirect(
      redirectUri,
      "invalid_scope",
      "The requested scopes are not allowed for this client",
      request.state,
    );
  }

  if (request.codeChallenge === undefined || request.codeChallengeMethod !== "S256") {
    oauthErrorRedirect(
      redirectUri,
      "invalid_request",
      "A valid S256 PKCE code challenge is required for every client",
      request.state,
    );
  }

  return {
    clientId: client.clientId,
    clientName: client.clientName,
    organizationId,
    organizationSlug,
    redirectUri,
    scope: scopes.join(" "),
    scopes,
    state: request.state,
    nonce: request.nonce,
    codeChallenge: request.codeChallenge,
    codeChallengeMethod: request.codeChallengeMethod,
    passwordLoginEnabled: client.passwordLoginEnabled && policy.passwordAllowed,
    passkeyLoginEnabled: client.passkeyLoginEnabled && policy.passkeyAllowed,
    requireVerifiedEmail: policy.requireVerifiedEmail,
    sessionLifetimeSeconds: Math.max(
      300,
      Math.min(
        policy.sessionLifetimeSeconds > 0
          ? policy.sessionLifetimeSeconds
          : policy.sessionLifetimeHours * 3600,
        2_592_000,
      ),
    ),
  };
}

function challengeContext(url: URL): string {
  const context = new URL(url);
  context.searchParams.delete("/passkeyOptions");
  context.searchParams.delete("/passkeyVerify");
  return context.toString();
}

async function completeAuthorization(
  authorization: AuthorizationContext,
  user: { id: string; username: string },
  cookies: Cookies,
): Promise<never> {
  const nowMs = Date.now();
  const code = generateOpaqueToken();
  await storeAuthorizationCode({
    code,
    clientId: authorization.clientId,
    userId: user.id,
    username: user.username,
    redirectUri: authorization.redirectUri,
    scope: authorization.scope,
    nonce: authorization.nonce ?? "",
    codeChallenge: authorization.codeChallenge ?? "",
    codeChallengeMethod: authorization.codeChallengeMethod ?? "",
    expiresAtMs: nowMs + authorizationCodeLifetimeMs,
  });
  const sessionLifetimeSeconds = authorization.sessionLifetimeSeconds;
  const sessionId = generateOpaqueToken();
  await createUiSession(
    sessionId,
    user.id,
    user.username,
    nowMs + sessionLifetimeSeconds * 1000,
  );
  cookies.set("af_session", sessionId, {
    httpOnly: true,
    secure: !import.meta.env.DEV,
    sameSite: "lax",
    path: "/",
    maxAge: sessionLifetimeSeconds,
  });
  redirect(
    303,
    buildAuthorizationCodeRedirect(authorization.redirectUri, code, authorization.state),
    {
      external: true,
    },
  );
}

async function getDummyPasswordHash(): Promise<string> {
  dummyPasswordHashPromise ??= hashPassword(crypto.randomUUID());
  try {
    return await dummyPasswordHashPromise;
  } catch (cause) {
    dummyPasswordHashPromise = undefined;
    throw cause;
  }
}

export const load: PageServerLoad = async ({ url, request, cookies, setHeaders }) => {
  if (request.method === "GET") {
    setHeaders({ "cache-control": "no-store", pragma: "no-cache" });
  }
  const authorization = await getAuthorizationContext(url);
  const promptParam = readSingleQueryParameter(url, "prompt");
  const promptTokens =
    promptParam.ok && promptParam.value
      ? new Set(promptParam.value.trim().split(/\s+/).filter(Boolean))
      : new Set<string>();
  const forceLogin = promptTokens.has("login");
  const promptNone = promptTokens.has("none");

  if (!forceLogin) {
    const existingSessionId = cookies.get("af_session");
    if (existingSessionId) {
      const uiSession = await getUiSession(existingSessionId);
      if (uiSession) {
        const user = await db
          .select({
            id: users.id,
            username: users.username,
            emailVerified: users.emailVerified,
          })
          .from(users)
          .where(eq(users.id, uiSession.userId))
          .get();
        if (
          user &&
          (await getActiveOrganizationMembership(user.id, authorization.organizationId)) &&
          (!authorization.requireVerifiedEmail || user.emailVerified)
        ) {
          const code = generateOpaqueToken();
          await storeAuthorizationCode({
            code,
            clientId: authorization.clientId,
            userId: user.id,
            username: user.username,
            redirectUri: authorization.redirectUri,
            scope: authorization.scope,
            nonce: authorization.nonce ?? "",
            codeChallenge: authorization.codeChallenge ?? "",
            codeChallengeMethod: authorization.codeChallengeMethod ?? "",
            expiresAtMs: Date.now() + authorizationCodeLifetimeMs,
          });
          redirect(
            303,
            buildAuthorizationCodeRedirect(authorization.redirectUri, code, authorization.state),
            { external: true },
          );
        }
      }
    }
  }

  if (promptNone) {
    oauthErrorRedirect(
      authorization.redirectUri,
      "login_required",
      "End-user authentication is required",
      authorization.state,
    );
  }

  const [form, identityProviders] = await Promise.all([
    superValidate(loginAdapter),
    db
      .select({
        slug: organizationIdentityProviders.slug,
        name: organizationIdentityProviders.name,
      })
      .from(organizationIdentityProviders)
      .where(
        and(
          eq(organizationIdentityProviders.organizationId, authorization.organizationId),
          eq(organizationIdentityProviders.enabled, true),
        ),
      )
      .orderBy(organizationIdentityProviders.name),
  ]);

  return {
    form,
    clientName: authorization.clientName,
    organizationSlug: authorization.organizationSlug,
    scopes: authorization.scopes,
    passwordLoginEnabled: authorization.passwordLoginEnabled,
    passkeyLoginEnabled: authorization.passkeyLoginEnabled,
    identityProviders,
  };
};

const authorizeActions = {
  password: async ({ request, url, cookies, getClientAddress, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", pragma: "no-cache" });
    const authorization = await getAuthorizationContext(url);
    if (!authorization.passwordLoginEnabled)
      error(403, "Password sign-in is disabled for this client");
    const form = await superValidate(request, loginAdapter);
    if (!form.valid) {
      form.data.password = "";
      return fail(400, { form });
    }

    if (!form.data.consent) {
      form.data.password = "";
      return message(form, "Approve the requested access to continue.", { status: 400 });
    }

    const rateLimit = await consumeLoginRateLimit(form.data.username, getClientAddress());
    if (rateLimit.limited) {
      form.data.password = "";
      return message(
        form,
        `Too many sign-in attempts. Try again in ${rateLimit.retryAfterSeconds} seconds.`,
        { status: 429 },
      );
    }

    const user = await getUserByIdentifier(form.data.username);
    const hasPassword = user && user.passwordHash !== PASSKEY_ONLY_PASSWORD_HASH;
    const passwordHash = hasPassword ? user.passwordHash : await getDummyPasswordHash();
    const passwordMatches = await verifyPassword(form.data.password, passwordHash);
    if (!user || !hasPassword || !passwordMatches) {
      form.data.password = "";
      return message(form, "Invalid username or password.", { status: 400 });
    }

    if (!(await getActiveOrganizationMembership(user.id, authorization.organizationId))) {
      form.data.password = "";
      return message(form, "Your account does not have access to this organization.", {
        status: 403,
      });
    }
    if (authorization.requireVerifiedEmail && !user.emailVerified) {
      form.data.password = "";
      return message(form, "Verify your email address before signing in to this organization.", {
        status: 403,
      });
    }

    if (needsPasswordRehash(user.passwordHash)) {
      const upgradedHash = await hashPassword(form.data.password);
      const update = await db
        .update(users)
        .set({
          passwordHash: upgradedHash,
          updatedAt: new Date().toISOString(),
          updatedBy: "password-hash-upgrade",
        })
        .where(and(eq(users.id, user.id), eq(users.passwordHash, user.passwordHash)))
        .returning({ id: users.id })
        .get();
      if (!update) {
        form.data.password = "";
        return message(form, "Sign-in could not be completed. Please try again.", { status: 409 });
      }
    }

    return completeAuthorization(authorization, user, cookies);
  },
  passkeyOptions: async ({ url, cookies, getClientAddress, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", pragma: "no-cache" });
    const authorization = await getAuthorizationContext(url);
    if (!authorization.passkeyLoginEnabled)
      error(403, "Passkey sign-in is disabled for this client");
    const limit = await consumePasskeyRateLimit(getClientAddress());
    if (limit.limited)
      return fail(429, { passkeyError: "Too many sign-in attempts. Try again later." });
    const options = await createPasskeyLoginOptions(url.toString());
    const session = await createPasskeyChallenge(
      "authentication",
      options.challenge,
      challengeContext(url),
    );
    cookies.set("af_passkey_login", session, {
      httpOnly: true,
      secure: !import.meta.env.DEV,
      sameSite: "strict",
      path: "/oauth2/authorize",
      maxAge: 300,
    });
    return { options };
  },
  passkeyVerify: async ({ request, url, cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", pragma: "no-cache" });
    const authorization = await getAuthorizationContext(url);
    if (!authorization.passkeyLoginEnabled)
      error(403, "Passkey sign-in is disabled for this client");
    const form = await superValidate(request, passkeyVerifyAdapter);
    if (!form.valid) {
      form.data.credential = "";
      return fail(400, { form });
    }
    const session = cookies.get("af_passkey_login");
    const { credential: response } = form.data;
    if (!session) {
      form.data.credential = "";
      return message(form, "Passkey sign-in could not be completed.", { status: 400 });
    }
    cookies.delete("af_passkey_login", { path: "/oauth2/authorize" });
    const challenge = await consumePasskeyChallenge(
      session,
      "authentication",
      challengeContext(url),
    );
    if (!challenge) {
      form.data.credential = "";
      return message(form, "Passkey sign-in expired. Try again.", { status: 400 });
    }
    const user = await verifyPasskeyLogin(response, challenge.challenge, url.toString());
    if (!user) {
      form.data.credential = "";
      return message(form, "Passkey sign-in could not be completed.", { status: 400 });
    }
    if (!(await getActiveOrganizationMembership(user.id, authorization.organizationId))) {
      form.data.credential = "";
      return message(form, "Your account does not have access to this organization.", {
        status: 403,
      });
    }
    if (authorization.requireVerifiedEmail && !user.emailVerified) {
      form.data.credential = "";
      return message(form, "Verify your email address before signing in to this organization.", {
        status: 403,
      });
    }
    return completeAuthorization(authorization, user, cookies);
  },
} satisfies Actions;

export const actions: Actions = {
  default: async (event) => {
    const form = await event.request.clone().formData();
    const action = form.get("_action");
    if (action === "passkeyOptions") return authorizeActions.passkeyOptions(event);
    if (action === "passkeyVerify") return authorizeActions.passkeyVerify(event);
    if (action !== null) return fail(400, { error: "Unknown authorization action." });
    return authorizeActions.password(event);
  },
};
