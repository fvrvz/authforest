import { isSafeRedirectUri } from "#server/oidc-authorize";
import type { AdminClientDetailsInput } from "#schemas/admin-client.schema";
import * as v from "valibot";

const publicKeySchema = v.object({
  kty: v.literal("EC"),
  crv: v.literal("P-256"),
  x: v.pipe(v.string(), v.regex(/^[A-Za-z0-9_-]{43}$/)),
  y: v.pipe(v.string(), v.regex(/^[A-Za-z0-9_-]{43}$/)),
  kid: v.optional(v.pipe(v.string(), v.maxLength(128))),
});
const allowedScopes = new Set(["openid", "profile", "email", "offline_access", "profile:write"]);

export async function parseClientPublicKey(keyText: FormDataEntryValue | null) {
  if (typeof keyText !== "string" || keyText.length > 4096) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(keyText);
  } catch (cause) {
    if (cause instanceof SyntaxError) return null;
    throw cause;
  }
  if (typeof raw !== "object" || raw === null || "d" in raw) return null;
  const parsed = v.safeParse(publicKeySchema, raw);
  if (!parsed.success) return null;
  try {
    await crypto.subtle.importKey(
      "jwk",
      parsed.output,
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
  } catch (cause) {
    if (cause instanceof DOMException || cause instanceof TypeError) return null;
    throw cause;
  }
  return JSON.stringify(parsed.output);
}

export function parseClientDetails(input: AdminClientDetailsInput) {
  const {
    clientId,
    clientName,
    redirectUris: redirectText,
    logoutUris: logoutText,
    scopes: scopeText,
  } = input;
  if (
    !/^[A-Za-z0-9._~-]{1,128}$/.test(clientId) ||
    clientName.trim().length < 2 ||
    clientName.trim().length > 120 ||
    redirectText.length > 10_000 ||
    logoutText.length > 10_000 ||
    scopeText.length > 1024
  )
    return null;
  const splitUris = (value: string) =>
    value
      .split(/[\n,]/)
      .map((part) => part.trim())
      .filter(Boolean);
  const redirects = splitUris(redirectText);
  const logout = splitUris(logoutText);
  const scopes = scopeText.trim().split(/\s+/).filter(Boolean);
  const refreshEnabled = input.refresh;
  if (
    redirects.length === 0 ||
    redirects.length > 10 ||
    logout.length > 10 ||
    [...redirects, ...logout].some((uri) => uri.length > 2048 || !isSafeRedirectUri(uri)) ||
    new Set(redirects).size !== redirects.length ||
    new Set(logout).size !== logout.length ||
    !scopes.includes("openid") ||
    new Set(scopes).size !== scopes.length ||
    (scopes.includes("offline_access") && !refreshEnabled) ||
    scopes.some((scope) => !allowedScopes.has(scope))
  )
    return null;
  return {
    clientId,
    clientName: clientName.trim(),
    redirectUrisJson: JSON.stringify(redirects),
    postLogoutRedirectUrisJson: JSON.stringify(logout),
    scopes: scopes.join(" "),
    grantTypes: refreshEnabled ? "authorization_code refresh_token" : "authorization_code",
  };
}
