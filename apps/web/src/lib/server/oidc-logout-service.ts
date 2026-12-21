import { and, eq } from "drizzle-orm";
import type { RequestEvent } from "@sveltejs/kit";
import { db } from "void/db";
import { oauthClients, organizationClients, organizations } from "@schema";
import { deleteUiSession, getUiSession } from "#server/auth-state";
import { resolveIssuer } from "#server/auth-helpers";
import {
  constantTimeEqualStrings,
  generateOpaqueToken,
  hashOpaqueToken,
  InvalidOidcIdTokenHintError,
  verifyOidcIdTokenHint,
} from "#server/crypto";
import { parseRegisteredUris } from "#server/oidc-client-config";

const MAX_LOGOUT_REQUEST_BYTES = 8_192;
const CONFIRMATION_COOKIE = "af_logout_confirmation";
const LOGOUT_FIELDS = [
  "id_token_hint",
  "client_id",
  "post_logout_redirect_uri",
  "state",
  "confirmation_token",
] as const;
const noStoreHeaders = {
  "cache-control": "no-store",
  pragma: "no-cache",
};

interface LogoutRequestFields {
  readonly idTokenHint?: string;
  readonly clientId?: string;
  readonly postLogoutRedirectUri?: string;
  readonly state?: string;
  readonly confirmationToken?: string;
}

type LogoutRequestResult =
  | { readonly ok: true; readonly value: LogoutRequestFields }
  | { readonly ok: false };

function fieldLimit(field: (typeof LOGOUT_FIELDS)[number]): number {
  switch (field) {
    case "id_token_hint":
      return MAX_LOGOUT_REQUEST_BYTES;
    case "post_logout_redirect_uri":
      return 2_048;
    case "state":
      return 2_048;
    case "client_id":
      return 256;
    case "confirmation_token":
      return 128;
  }
}

function parseLogoutParameters(parameters: URLSearchParams): LogoutRequestResult {
  const fields: Record<(typeof LOGOUT_FIELDS)[number], string | undefined> = {
    id_token_hint: undefined,
    client_id: undefined,
    post_logout_redirect_uri: undefined,
    state: undefined,
    confirmation_token: undefined,
  };
  for (const field of LOGOUT_FIELDS) {
    const values = parameters.getAll(field);
    if (values.length > 1 || (values[0]?.length ?? 0) > fieldLimit(field)) {
      return { ok: false };
    }
    fields[field] = values[0];
  }

  return {
    ok: true,
    value: {
      idTokenHint: fields.id_token_hint,
      clientId: fields.client_id,
      postLogoutRedirectUri: fields.post_logout_redirect_uri,
      state: fields.state,
      confirmationToken: fields.confirmation_token,
    },
  };
}

export async function readLogoutRequest(request: Request): Promise<LogoutRequestResult> {
  if (request.url.length > MAX_LOGOUT_REQUEST_BYTES) {
    return { ok: false };
  }

  if (request.method === "GET") {
    return parseLogoutParameters(new URL(request.url).searchParams);
  }
  if (request.method !== "POST") {
    return { ok: false };
  }

  const contentType = request.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
  if (contentType !== "application/x-www-form-urlencoded" || !request.body) {
    return { ok: false };
  }
  const contentLength = request.headers.get("content-length");
  if (
    contentLength !== null &&
    (!/^\d+$/.test(contentLength) || Number(contentLength) > MAX_LOGOUT_REQUEST_BYTES)
  ) {
    return { ok: false };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      totalBytes += value.byteLength;
      if (totalBytes > MAX_LOGOUT_REQUEST_BYTES) {
        await reader.cancel();
        return { ok: false };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bodyBytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bodyBytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let body: string;
  try {
    body = new TextDecoder("utf-8", { fatal: true }).decode(bodyBytes);
  } catch {
    return { ok: false };
  }
  return parseLogoutParameters(new URLSearchParams(body));
}

function logoutError(code: string, description: string, status = 400): Response {
  return Response.json(
    { error: code, error_description: description },
    { status, headers: noStoreHeaders },
  );
}

function textResponse(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { ...noStoreHeaders, "content-type": "text/plain; charset=utf-8" },
  });
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

async function confirmationResponse(
  event: RequestEvent,
  fields: LogoutRequestFields,
  sessionId: string | undefined,
): Promise<Response> {
  const token = generateOpaqueToken();
  const binding = sessionId ? await hashOpaqueToken(sessionId) : "anonymous";
  event.cookies.set(CONFIRMATION_COOKIE, `${binding}.${token}`, {
    httpOnly: true,
    secure: !import.meta.env.DEV,
    sameSite: "strict",
    path: "/",
    maxAge: 300,
  });

  const hiddenFields = [
    ["id_token_hint", fields.idTokenHint],
    ["client_id", fields.clientId],
    ["post_logout_redirect_uri", fields.postLogoutRedirectUri],
    ["state", fields.state],
    ["confirmation_token", token],
  ]
    .filter((entry): entry is [string, string] => entry[1] !== undefined)
    .map(([name, value]) => `<input type="hidden" name="${name}" value="${escapeHtml(value)}">`)
    .join("");

  const headers = new Headers(noStoreHeaders);
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set(
    "content-security-policy",
    "default-src 'none'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  );
  headers.set("x-content-type-options", "nosniff");
  headers.set("x-frame-options", "DENY");
  headers.set("referrer-policy", "no-referrer");
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><title>Sign out</title><h1>Sign out of AuthForest?</h1><p>Confirm to end your AuthForest session.</p><form method="post" action="/oauth2/logout">${hiddenFields}<button type="submit">Sign out</button></form></html>`,
    { headers },
  );
}

async function hasLogoutConfirmation(
  event: RequestEvent,
  token: string | undefined,
  sessionId: string | undefined,
): Promise<boolean> {
  if (!token) {
    return false;
  }
  const cookie = event.cookies.get(CONFIRMATION_COOKIE);
  const separator = cookie?.indexOf(".") ?? -1;
  if (!cookie || separator <= 0) {
    return false;
  }
  const cookieBinding = cookie.slice(0, separator);
  const cookieToken = cookie.slice(separator + 1);
  const expectedBinding = sessionId ? await hashOpaqueToken(sessionId) : "anonymous";
  return (
    constantTimeEqualStrings(cookieBinding, expectedBinding) &&
    constantTimeEqualStrings(cookieToken, token)
  );
}

async function validateClientRedirect(
  clientId: string | undefined,
  redirectUri: string | undefined,
  validateClientIdentifier: boolean,
): Promise<{ readonly ok: true; readonly location?: string } | { readonly ok: false }> {
  if (!redirectUri && !validateClientIdentifier) {
    return { ok: true };
  }
  if (!clientId) {
    return { ok: false };
  }

  const client = await db
    .select({ client: oauthClients })
    .from(oauthClients)
    .innerJoin(organizationClients, eq(organizationClients.clientId, oauthClients.clientId))
    .innerJoin(organizations, eq(organizations.id, organizationClients.organizationId))
    .where(and(eq(oauthClients.clientId, clientId), eq(organizations.status, "active")))
    .get();
  if (!client) {
    return { ok: false };
  }
  const clientConfig = client.client;
  if (!redirectUri) {
    return { ok: true };
  }

  const allowedUris = parseRegisteredUris(clientConfig.postLogoutRedirectUrisJson);
  if (!allowedUris) {
    throw new Error("OAuth client post-logout redirect configuration is invalid");
  }
  if (!allowedUris.includes(redirectUri)) {
    return { ok: false };
  }
  return { ok: true, location: redirectUri };
}

export async function handleOidcLogoutRequest(event: RequestEvent): Promise<Response> {
  const formResult = await readLogoutRequest(event.request);
  if (!formResult.ok) {
    return logoutError("invalid_request", "A valid logout request is required.");
  }
  const fields = formResult.value;
  const sessionId = event.cookies.get("af_session");
  const session = sessionId ? await getUiSession(sessionId) : undefined;

  let hint: Awaited<ReturnType<typeof verifyOidcIdTokenHint>> | undefined;
  if (fields.idTokenHint) {
    try {
      hint = await verifyOidcIdTokenHint(fields.idTokenHint, resolveIssuer(event.request.url));
    } catch (error) {
      if (error instanceof InvalidOidcIdTokenHintError) {
        return logoutError("invalid_request", "The ID-token hint is invalid.");
      }
      throw error;
    }
    if (fields.clientId && fields.clientId !== hint.clientId) {
      return logoutError(
        "invalid_request",
        "The client identifier does not match the ID-token hint.",
      );
    }
    if (session && session.userId !== hint.subject) {
      return logoutError(
        "invalid_request",
        "The ID-token hint does not match the current session.",
      );
    }
    if (hint.expired && (!session || session.userId !== hint.subject)) {
      return logoutError(
        "invalid_request",
        "The expired ID-token hint does not match a current session.",
      );
    }
  }

  const clientId = hint?.clientId ?? fields.clientId;
  const redirect = await validateClientRedirect(
    clientId,
    fields.postLogoutRedirectUri,
    fields.clientId !== undefined,
  );
  if (!redirect.ok) {
    return logoutError("invalid_request", "The post-logout redirect URI is not registered.");
  }

  if (
    !fields.idTokenHint &&
    (event.request.method !== "POST" ||
      !(await hasLogoutConfirmation(event, fields.confirmationToken, sessionId)))
  ) {
    return confirmationResponse(event, fields, sessionId);
  }

  if (sessionId) {
    await deleteUiSession(sessionId);
  }
  event.cookies.delete("af_session", { path: "/" });
  event.cookies.delete(CONFIRMATION_COOKIE, { path: "/" });

  if (redirect.location) {
    const target = new URL(redirect.location);
    if (fields.state !== undefined) {
      target.searchParams.set("state", fields.state);
    }
    return new Response(null, {
      status: 303,
      headers: { ...noStoreHeaders, location: target.toString() },
    });
  }
  return textResponse("You have been signed out.");
}
