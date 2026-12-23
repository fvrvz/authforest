/// <reference types="@cloudflare/vitest-plugin/types" />

import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import { withFrameworkRequest } from "void/_env";
import { hashOpaqueToken, hashPassword } from "#server/crypto";

const issuer = "https://identity.example.test";
const redirectUri = "https://rp.example.test/callback";
const pkceChallenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

function fetchWorker(request: Request): Promise<Response> {
  return withFrameworkRequest(env, () => exports.default.fetch(request));
}

function authorizeUrl(extra: Record<string, string> = {}): string {
  const url = new URL("/oauth2/authorize", issuer);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", extra.client_id ?? "");
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("scope", extra.scope ?? "openid profile");
  url.searchParams.set("state", extra.state ?? "sso-state-1");
  url.searchParams.set("code_challenge", pkceChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  if (extra.prompt) url.searchParams.set("prompt", extra.prompt);
  return url.toString();
}

describe("SSO session reuse and absolute refresh-token family boundary", () => {
  it("reuses valid af_session on /oauth2/authorize, honors prompt=login/none, and preserves family_expires_at on rotation", async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const orgId = crypto.randomUUID();
    const orgSlug = `sso-${suffix}`;
    const userId = crypto.randomUUID();
    const username = `sso-user-${suffix}`;
    const membershipId = crypto.randomUUID();
    const clientId = `sso-client-${suffix}`;
    const sessionToken = `session-tok-${suffix}`;
    const sessionHash = await hashOpaqueToken(sessionToken);
    const rawRefresh = `rt-initial-${suffix}`;
    const rawRefreshHash = await hashOpaqueToken(rawRefresh);
    const familyId = `fam-abs-${suffix}`;

    const nowMs = Date.now();
    const issuedAt = new Date(nowMs - 60_000).toISOString();
    const authTime = issuedAt;
    const originalFamilyExpiry = new Date(nowMs + 30 * 60_000).toISOString();
    const uiExpiry = new Date(nowMs + 60 * 60_000).toISOString();
    const passwordHash = await hashPassword("SsoPassword123!");

    await env.DB.batch([
      env.DB.prepare("INSERT INTO organizations (id, slug, name) VALUES (?, ?, ?)").bind(
        orgId,
        orgSlug,
        "SSO Test Org",
      ),
      env.DB.prepare(
        "INSERT INTO organization_auth_policies (organization_id, password_allowed, passkey_allowed, require_verified_email, require_mfa) VALUES (?, 1, 1, 0, 0)",
      ).bind(orgId),
      env.DB.prepare(
        "INSERT INTO users (id, username, email, password_hash, email_verified) VALUES (?, ?, ?, ?, 1)",
      ).bind(userId, username, `${username}@example.test`, passwordHash),
      env.DB.prepare(
        "INSERT INTO organization_memberships (id, organization_id, user_id, status) VALUES (?, ?, ?, 'active')",
      ).bind(membershipId, orgId, userId),
      env.DB.prepare(
        `INSERT INTO oauth_clients (id, client_id, client_name, client_type, redirect_uris_json, scopes, grant_types, refresh_token_expiry_hours)
         VALUES (?, ?, 'SSO App', 'public', ?, 'openid profile offline_access', 'authorization_code refresh_token', 2)`,
      ).bind(crypto.randomUUID(), clientId, JSON.stringify([redirectUri])),
      env.DB.prepare(
        "INSERT INTO organization_clients (client_id, organization_id) VALUES (?, ?)",
      ).bind(clientId, orgId),
      env.DB.prepare(
        "INSERT INTO ui_sessions (session_hash, user_id, username, issued_at, expires_at) VALUES (?, ?, ?, ?, ?)",
      ).bind(sessionHash, userId, username, issuedAt, uiExpiry),
      env.DB.prepare(
        `INSERT INTO refresh_tokens (jti, user_id, username, client_id, scope, access_token_id, issued_at, expires_at, family_id, family_expires_at, auth_time)
         VALUES (?, ?, ?, ?, 'openid offline_access', '', ?, ?, ?, ?, ?)`,
      ).bind(
        rawRefreshHash,
        userId,
        username,
        clientId,
        issuedAt,
        originalFamilyExpiry,
        familyId,
        originalFamilyExpiry,
        authTime,
      ),
    ]);

    try {
      // 1. Valid SSO session redirects immediately with authorization code
      const ssoRes = await fetchWorker(
        new Request(authorizeUrl({ client_id: clientId, state: "state-sso" }), {
          headers: { cookie: `af_session=${sessionToken}` },
          redirect: "manual",
        }),
      );
      expect(ssoRes.status).toBe(303);
      const ssoLocation = new URL(ssoRes.headers.get("location") ?? "");
      expect(ssoLocation.origin + ssoLocation.pathname).toBe(redirectUri);
      expect(ssoLocation.searchParams.get("code")).toBeTruthy();
      expect(ssoLocation.searchParams.get("state")).toBe("state-sso");

      // 2. prompt=login bypasses SSO and renders login screen
      const forcedLogin = await fetchWorker(
        new Request(authorizeUrl({ client_id: clientId, prompt: "login" }), {
          headers: { cookie: `af_session=${sessionToken}` },
          redirect: "manual",
        }),
      );
      expect(forcedLogin.status).toBe(200);

      // 3. prompt=none without session returns error=login_required
      const promptNone = await fetchWorker(
        new Request(authorizeUrl({ client_id: clientId, prompt: "none", state: "state-none" }), {
          redirect: "manual",
        }),
      );
      expect(promptNone.status).toBe(303);
      const promptNoneLocation = new URL(promptNone.headers.get("location") ?? "");
      expect(promptNoneLocation.searchParams.get("error")).toBe("login_required");
      expect(promptNoneLocation.searchParams.get("state")).toBe("state-none");

      // 4. Refresh rotation preserves exact original family_expires_at (no sliding extension)
      const rotateRes = await fetchWorker(
        new Request(`${issuer}/oauth2/token`, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded", origin: issuer },
          body: new URLSearchParams({
            grant_type: "refresh_token",
            refresh_token: rawRefresh,
            client_id: clientId,
          }).toString(),
        }),
      );
      expect(rotateRes.status).toBe(200);
      const tokenPayload = (await rotateRes.json()) as {
        access_token?: string;
        id_token?: string;
        refresh_token?: string;
      };
      expect(tokenPayload.refresh_token).toBeTruthy();
      expect(tokenPayload.access_token).toBeTruthy();
      expect(tokenPayload.id_token).toBeTruthy();

      const decodeClaims = (jwt: string) =>
        JSON.parse(atob(jwt.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/"))) as {
          org_groups?: string[];
        };
      expect(decodeClaims(tokenPayload.access_token!).org_groups).toEqual([]);
      expect(decodeClaims(tokenPayload.id_token!).org_groups).toEqual([]);

      const nextHash = await hashOpaqueToken(tokenPayload.refresh_token!);
      const nextRow = await env.DB.prepare(
        "SELECT expires_at, family_expires_at FROM refresh_tokens WHERE jti = ?",
      )
        .bind(nextHash)
        .first<{ expires_at: string; family_expires_at: string }>();
      expect(nextRow?.family_expires_at).toBe(originalFamilyExpiry);
      expect(Date.parse(nextRow?.expires_at ?? "")).toBeLessThanOrEqual(
        Date.parse(originalFamilyExpiry),
      );
    } finally {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM authorization_codes WHERE client_id = ?").bind(clientId),
        env.DB.prepare("DELETE FROM refresh_tokens WHERE client_id = ?").bind(clientId),
        env.DB.prepare("DELETE FROM ui_sessions WHERE session_hash = ?").bind(sessionHash),
        env.DB.prepare("DELETE FROM oauth_clients WHERE client_id = ?").bind(clientId),
        env.DB.prepare("DELETE FROM organizations WHERE id = ?").bind(orgId),
        env.DB.prepare("DELETE FROM users WHERE id = ?").bind(userId),
      ]);
    }
  });
});
