import { and, eq, gt } from "drizzle-orm";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { db } from "void/db";
import {
  oidcFederationStates,
  organizationIdentityProviders,
  organizationMembershipRoles,
  organizationMemberships,
  organizationRoles,
  organizations,
  users,
} from "@schema";
import {
  generateOpaqueToken,
  hashOpaqueToken,
  PASSKEY_ONLY_PASSWORD_HASH,
} from "#server/crypto";
import { decryptSecret } from "#server/secret-box";

const STATE_LIFETIME_MS = 10 * 60 * 1000;

export function sanitizeReturnTo(raw: string | null): string {
  if (!raw) return "/admin/overview";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return "/admin/overview";
  }
  return trimmed.slice(0, 512);
}

function isHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  try {
    return new URL(raw).protocol === "https:";
  } catch {
    return false;
  }
}

async function createPkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const bytes = new Uint8Array(digest);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export interface UpstreamDiscovery {
  readonly issuer: string;
  readonly authorizationEndpoint: string;
  readonly tokenEndpoint: string;
  readonly jwksUri: string;
}

export async function fetchUpstreamDiscovery(issuerUrl: string): Promise<UpstreamDiscovery> {
  const base = issuerUrl.replace(/\/+$/, "");
  const res = await fetch(`${base}/.well-known/openid-configuration`, {
    headers: { accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`Upstream OIDC discovery failed (${res.status}).`);
  }
  const doc = (await res.json()) as Record<string, unknown>;
  if (
    !isHttpsUrl(doc.issuer) ||
    !isHttpsUrl(doc.authorization_endpoint) ||
    !isHttpsUrl(doc.token_endpoint) ||
    !isHttpsUrl(doc.jwks_uri)
  ) {
    throw new Error("Upstream OIDC discovery document is missing required HTTPS endpoints.");
  }
  return {
    issuer: doc.issuer,
    authorizationEndpoint: doc.authorization_endpoint,
    tokenEndpoint: doc.token_endpoint,
    jwksUri: doc.jwks_uri,
  };
}

export async function startFederationLogin(input: {
  organizationSlug: string;
  providerSlug: string;
  origin: string;
  returnTo: string | null;
}): Promise<{ ok: true; redirectUrl: string } | { ok: false; status: 404 | 502; error: string }> {
  const provider = await db
    .select({
      id: organizationIdentityProviders.id,
      organizationId: organizationIdentityProviders.organizationId,
      issuerUrl: organizationIdentityProviders.issuerUrl,
      clientId: organizationIdentityProviders.clientId,
      scopes: organizationIdentityProviders.scopes,
    })
    .from(organizationIdentityProviders)
    .innerJoin(organizations, eq(organizations.id, organizationIdentityProviders.organizationId))
    .where(
      and(
        eq(organizations.slug, input.organizationSlug),
        eq(organizations.status, "active"),
        eq(organizationIdentityProviders.slug, input.providerSlug),
        eq(organizationIdentityProviders.enabled, true),
      ),
    )
    .get();

  if (!provider) {
    return { ok: false, status: 404, error: "Identity provider not found or disabled." };
  }

  let discovery: UpstreamDiscovery;
  try {
    discovery = await fetchUpstreamDiscovery(provider.issuerUrl);
  } catch (error) {
    return {
      ok: false,
      status: 502,
      error: error instanceof Error ? error.message : "Unable to reach identity provider.",
    };
  }

  const state = generateOpaqueToken();
  const nonce = generateOpaqueToken();
  const codeVerifier = generateOpaqueToken();
  const codeChallenge = await createPkceChallenge(codeVerifier);
  const stateHash = await hashOpaqueToken(state);
  const expiresAt = new Date(Date.now() + STATE_LIFETIME_MS).toISOString();

  await db
    .insert(oidcFederationStates)
    .values({
      stateHash,
      providerId: provider.id,
      organizationId: provider.organizationId,
      nonce,
      codeVerifier,
      returnTo: sanitizeReturnTo(input.returnTo),
      expiresAt,
    })
    .run();

  const redirectUri = `${input.origin}/oauth2/federation/callback`;
  const authUrl = new URL(discovery.authorizationEndpoint);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("client_id", provider.clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("scope", provider.scopes);
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("nonce", nonce);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");

  return { ok: true, redirectUrl: authUrl.toString() };
}

export async function consumeFederationState(rawState: string, nowMs = Date.now()) {
  const stateHash = await hashOpaqueToken(rawState);
  const nowIso = new Date(nowMs).toISOString();
  return db
    .delete(oidcFederationStates)
    .where(and(eq(oidcFederationStates.stateHash, stateHash), gt(oidcFederationStates.expiresAt, nowIso)))
    .returning()
    .get();
}

export async function completeFederationCallback(input: {
  code: string;
  state: string;
  origin: string;
}): Promise<
  | {
      ok: true;
      userId: string;
      username: string;
      organizationId: string;
      returnTo: string;
    }
  | { ok: false; status: 400 | 403 | 502; error: string }
> {
  const storedState = await consumeFederationState(input.state);
  if (!storedState) {
    return { ok: false, status: 400, error: "Invalid or expired federation state." };
  }

  const provider = await db
    .select()
    .from(organizationIdentityProviders)
    .where(
      and(
        eq(organizationIdentityProviders.id, storedState.providerId),
        eq(organizationIdentityProviders.organizationId, storedState.organizationId),
        eq(organizationIdentityProviders.enabled, true),
      ),
    )
    .get();
  if (!provider) {
    return { ok: false, status: 400, error: "Identity provider is no longer available." };
  }

  let discovery: UpstreamDiscovery;
  try {
    discovery = await fetchUpstreamDiscovery(provider.issuerUrl);
  } catch (error) {
    return {
      ok: false,
      status: 502,
      error: error instanceof Error ? error.message : "Unable to reach identity provider.",
    };
  }

  const clientSecret = await decryptSecret(provider.clientSecretEncrypted);
  const redirectUri = `${input.origin}/oauth2/federation/callback`;
  const tokenRes = await fetch(discovery.tokenEndpoint, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: input.code,
      redirect_uri: redirectUri,
      client_id: provider.clientId,
      client_secret: clientSecret,
      code_verifier: storedState.codeVerifier,
    }).toString(),
  });
  if (!tokenRes.ok) {
    return { ok: false, status: 502, error: "Upstream token exchange failed." };
  }
  const tokenData = (await tokenRes.json()) as { id_token?: unknown };
  if (typeof tokenData.id_token !== "string") {
    return { ok: false, status: 502, error: "Upstream response did not include an ID token." };
  }

  let payload: Record<string, unknown>;
  try {
    const jwks = createRemoteJWKSet(new URL(discovery.jwksUri));
    const verified = await jwtVerify(tokenData.id_token, jwks, {
      issuer: discovery.issuer,
      audience: provider.clientId,
    });
    payload = verified.payload as Record<string, unknown>;
  } catch {
    return { ok: false, status: 400, error: "Upstream ID token verification failed." };
  }

  if (payload.nonce !== storedState.nonce) {
    return { ok: false, status: 400, error: "Upstream ID token nonce mismatch." };
  }

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const emailVerified = payload.email_verified === true;
  if (!email || !emailVerified) {
    return {
      ok: false,
      status: 403,
      error: "A verified email address from the identity provider is required.",
    };
  }

  const existingUser = await db
    .select({ id: users.id, username: users.username })
    .from(users)
    .where(eq(users.email, email))
    .get();

  let userId: string;
  let username: string;

  if (existingUser) {
    userId = existingUser.id;
    username = existingUser.username;
    await ensureActiveMembership(userId, storedState.organizationId);
  } else {
    userId = crypto.randomUUID();
    const baseUsername = email.split("@")[0]?.replace(/[^a-zA-Z0-9._-]/g, "") || "user";
    username = `${baseUsername}-${userId.slice(0, 6)}`.slice(0, 64);
    const firstName = typeof payload.given_name === "string" ? payload.given_name.slice(0, 100) : "";
    const lastName = typeof payload.family_name === "string" ? payload.family_name.slice(0, 100) : "";

    await db
      .insert(users)
      .values({
        id: userId,
        username,
        email,
        firstName,
        lastName,
        emailVerified: true,
        passwordHash: PASSKEY_ONLY_PASSWORD_HASH,
        createdBy: `federation:${provider.slug}`,
        updatedBy: `federation:${provider.slug}`,
      })
      .run();

    await ensureActiveMembership(userId, storedState.organizationId);
  }

  return {
    ok: true,
    userId,
    username,
    organizationId: storedState.organizationId,
    returnTo: sanitizeReturnTo(storedState.returnTo),
  };
}

async function ensureActiveMembership(userId: string, organizationId: string): Promise<void> {
  const existing = await db
    .select({ id: organizationMemberships.id })
    .from(organizationMemberships)
    .where(
      and(
        eq(organizationMemberships.userId, userId),
        eq(organizationMemberships.organizationId, organizationId),
      ),
    )
    .get();
  if (existing) return;

  const userRole = await db
    .select({ id: organizationRoles.id })
    .from(organizationRoles)
    .where(
      and(
        eq(organizationRoles.organizationId, organizationId),
        eq(organizationRoles.name, "user"),
      ),
    )
    .get();

  const membershipId = crypto.randomUUID();
  await db
    .insert(organizationMemberships)
    .values({
      id: membershipId,
      organizationId,
      userId,
      status: "active",
      createdBy: "federation",
      joinedAt: new Date().toISOString(),
    })
    .run();

  if (userRole) {
    await db
      .insert(organizationMembershipRoles)
      .values({
        organizationId,
        membershipId,
        roleId: userRole.id,
      })
      .onConflictDoNothing()
      .run();
  }
}
