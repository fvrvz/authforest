import { and, eq } from "drizzle-orm";
import { error, fail, redirect } from "@sveltejs/kit";
import type { Actions, PageServerLoad } from "./$types";
import * as v from "valibot";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { db } from "void/db";
import { oauthClients, users } from "@schema";
import {
  AuthorizeQuerySchema,
  RedirectUrisSchema,
} from "#schemas/oauth.schema";
import { AuthorizeLoginSchema } from "#schemas/auth.schema";
import { consumeLoginRateLimit } from "#server/auth-rate-limit";
import {
  createUiSession,
  storeAuthorizationCode,
} from "#server/auth-state";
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
  verifyPassword,
} from "#server/crypto";
import { getUserByIdentifier } from "#server/auth-helpers";
import { ensureSeeded } from "#server/seed";

const loginAdapter = valibot(AuthorizeLoginSchema);
const authorizationCodeLifetimeMs = 5 * 60 * 1000;
const uiSessionLifetimeSeconds = 12 * 60 * 60;
const uiSessionLifetimeMs = uiSessionLifetimeSeconds * 1000;
const supportedScopes = new Set(["openid", "profile", "email", "offline_access"]);
let dummyPasswordHashPromise: Promise<string> | undefined;

interface AuthorizationContext {
  readonly clientId: string;
  readonly clientName: string;
  readonly redirectUri: string;
  readonly scope: string;
  readonly scopes: ReadonlyArray<string>;
  readonly state?: string;
  readonly nonce?: string;
  readonly codeChallenge?: string;
  readonly codeChallengeMethod?: string;
}

function oauthErrorRedirect(
  redirectUri: string,
  code: string,
  description: string,
  state?: string,
): never {
  redirect(
    303,
    buildAuthorizationErrorRedirect(redirectUri, code, description, state),
    { external: true },
  );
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

  const client = await db
    .select()
    .from(oauthClients)
    .where(eq(oauthClients.clientId, clientIdParam.value))
    .get();
  if (!client) {
    error(400, "Unknown client_id");
  }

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
    oauthErrorRedirect(redirectUri, "invalid_request", "Invalid authorization parameters", safeState);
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

  if (
    (request.codeChallenge !== undefined && request.codeChallengeMethod !== "S256") ||
    (request.codeChallenge === undefined && request.codeChallengeMethod !== undefined) ||
    (client.clientType === "public" && request.codeChallenge === undefined)
  ) {
    oauthErrorRedirect(
      redirectUri,
      "invalid_request",
      "A valid S256 PKCE code challenge is required",
      request.state,
    );
  }

  return {
    clientId: client.clientId,
    clientName: client.clientName,
    redirectUri,
    scope: scopes.join(" "),
    scopes,
    state: request.state,
    nonce: request.nonce,
    codeChallenge: request.codeChallenge,
    codeChallengeMethod: request.codeChallengeMethod,
  };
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

export const load: PageServerLoad = async ({ url, request, setHeaders }) => {
  if (request.method === "GET") {
    setHeaders({ "cache-control": "no-store", pragma: "no-cache" });
  }
  const authorization = await getAuthorizationContext(url);
  const form = await superValidate(loginAdapter);

  return {
    form,
    clientName: authorization.clientName,
    scopes: authorization.scopes,
  };
};

export const actions: Actions = {
  default: async ({ request, url, cookies, getClientAddress, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", pragma: "no-cache" });
    const authorization = await getAuthorizationContext(url);
    const form = await superValidate(request, loginAdapter);
    if (!form.valid) {
      form.data.password = "";
      return fail(400, { form });
    }

    if (!form.data.consent) {
      form.data.password = "";
      return message(form, "Approve the requested access to continue.", { status: 400 });
    }

    const rateLimit = await consumeLoginRateLimit(
      form.data.username,
      getClientAddress(),
    );
    if (rateLimit.limited) {
      form.data.password = "";
      return message(
        form,
        `Too many sign-in attempts. Try again in ${rateLimit.retryAfterSeconds} seconds.`,
        { status: 429 },
      );
    }

    const user = await getUserByIdentifier(form.data.username);
    const passwordHash = user?.passwordHash ?? (await getDummyPasswordHash());
    const passwordMatches = await verifyPassword(form.data.password, passwordHash);
    if (!user || !passwordMatches) {
      form.data.password = "";
      return message(form, "Invalid username or password.", { status: 400 });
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
        .where(
          and(
            eq(users.id, user.id),
            eq(users.passwordHash, user.passwordHash),
          ),
        )
        .returning({ id: users.id })
        .get();
      if (!update) {
        form.data.password = "";
        return message(form, "Sign-in could not be completed. Please try again.", { status: 409 });
      }
    }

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

    const sessionId = generateOpaqueToken();
    await createUiSession(
      sessionId,
      user.id,
      user.username,
      nowMs + uiSessionLifetimeMs,
    );
    cookies.set("af_session", sessionId, {
      httpOnly: true,
      secure: !import.meta.env.DEV,
      sameSite: "lax",
      path: "/",
      maxAge: uiSessionLifetimeSeconds,
    });

    redirect(
      303,
      buildAuthorizationCodeRedirect(
        authorization.redirectUri,
        code,
        authorization.state,
      ),
      { external: true },
    );
  },
};
