/// <reference types="@cloudflare/vitest-plugin/types" />

import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import { withFrameworkRequest } from "void/_env";
import { hashPassword } from "#server/crypto";

const issuer = "https://identity.example.test";

function fetchWorker(request: Request): Promise<Response> {
  return withFrameworkRequest(env, () => exports.default.fetch(request));
}

function formRequest(path: string, body: Record<string, string>, cookie?: string): Request {
  const headers: Record<string, string> = {
    "content-type": "application/x-www-form-urlencoded",
    origin: issuer,
    accept: "text/html",
    "cf-connecting-ip": "127.0.0.1",
  };
  if (cookie) headers.cookie = cookie;
  return new Request(`${issuer}${path}`, {
    method: "POST",
    headers,
    body: new URLSearchParams(body).toString(),
    redirect: "manual",
  });
}

function extractCookieHeader(response: Response): string {
  const setCookies = response.headers.getSetCookie?.() ?? [];
  return setCookies.map((c) => c.split(";")[0]).join("; ");
}

async function seedOrgAdminAndClient(suffix: string, label: string) {
  const orgId = crypto.randomUUID();
  const orgSlug = `sess-${label}-${suffix}`;
  const userId = crypto.randomUUID();
  const username = `sess-admin-${label}-${suffix}`;
  const membershipId = crypto.randomUUID();
  const roleId = crypto.randomUUID();
  const clientId = `sess-client-${label}-${suffix}`;
  const password = "SessionTestPassword123!";
  const passwordHash = await hashPassword(password);

  await env.DB.batch([
    env.DB.prepare("INSERT INTO organizations (id, slug, name) VALUES (?, ?, ?)").bind(
      orgId,
      orgSlug,
      `Org ${label}`,
    ),
    env.DB.prepare(
      "INSERT INTO users (id, username, email, password_hash) VALUES (?, ?, ?, ?)",
    ).bind(userId, username, `${username}@example.test`, passwordHash),
    env.DB.prepare(
      "INSERT INTO organization_memberships (id, organization_id, user_id, status) VALUES (?, ?, ?, 'active')",
    ).bind(membershipId, orgId, userId),
    env.DB.prepare(
      "INSERT INTO organization_roles (id, organization_id, name, description, is_system) VALUES (?, ?, 'admin', 'Admin', 1)",
    ).bind(roleId, orgId),
    env.DB.prepare(
      "INSERT INTO organization_membership_roles (organization_id, membership_id, role_id) VALUES (?, ?, ?)",
    ).bind(orgId, membershipId, roleId),
    env.DB.prepare(
      `INSERT INTO oauth_clients (id, client_id, client_name, client_type, redirect_uris_json, scopes, grant_types)
       VALUES (?, ?, ?, 'public', '["https://app.example.test/cb"]', 'openid profile', 'authorization_code')`,
    ).bind(crypto.randomUUID(), clientId, `App ${label}`),
    env.DB.prepare(
      "INSERT INTO organization_clients (client_id, organization_id) VALUES (?, ?)",
    ).bind(clientId, orgId),
  ]);

  const loginRes = await fetchWorker(formRequest("/admin/login?/password", { username, password }));
  const loginCookie = extractCookieHeader(loginRes);
  if (!loginCookie) throw new Error(`Login failed for ${username} (status ${loginRes.status})`);

  return { orgId, orgSlug, userId, username, clientId, cookie: `${loginCookie}; af_organization=${orgSlug}` };
}

describe("admin sessions Worker contract", () => {
  it("lists tenant-scoped sessions and supports single, user, and client revocation with cross-tenant isolation", async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const orgA = await seedOrgAdminAndClient(suffix, "a");
    const orgB = await seedOrgAdminAndClient(suffix, "b");

    const now = Date.now();
    const issuedAt = new Date(now - 60_000).toISOString();
    const expiresAt = new Date(now + 3_600_000).toISOString();
    const jtiSingle = `jti-single-${suffix}`;
    const atSingle = `at-single-${suffix}`;
    const jtiUser1 = `jti-user1-${suffix}`;
    const jtiClient1 = `jti-client1-${suffix}`;
    const jtiOrgB = `jti-orgb-${suffix}`;

    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO refresh_tokens (jti, user_id, username, client_id, scope, access_token_id, issued_at, expires_at, family_id)
         VALUES (?, ?, ?, ?, 'openid profile', ?, ?, ?, ?)`,
      ).bind(jtiSingle, orgA.userId, orgA.username, orgA.clientId, atSingle, issuedAt, expiresAt, `fam-1-${suffix}`),
      env.DB.prepare(
        `INSERT INTO refresh_tokens (jti, user_id, username, client_id, scope, access_token_id, issued_at, expires_at, family_id)
         VALUES (?, ?, ?, ?, 'openid', ?, ?, ?, ?)`,
      ).bind(jtiUser1, orgA.userId, orgA.username, orgA.clientId, `at-user1-${suffix}`, issuedAt, expiresAt, `fam-2-${suffix}`),
      env.DB.prepare(
        `INSERT INTO refresh_tokens (jti, user_id, username, client_id, scope, access_token_id, issued_at, expires_at, family_id)
         VALUES (?, ?, ?, ?, 'openid', ?, ?, ?, ?)`,
      ).bind(jtiClient1, orgA.userId, orgA.username, orgA.clientId, `at-client1-${suffix}`, issuedAt, expiresAt, `fam-3-${suffix}`),
      env.DB.prepare(
        `INSERT INTO refresh_tokens (jti, user_id, username, client_id, scope, access_token_id, issued_at, expires_at, family_id)
         VALUES (?, ?, ?, ?, 'openid', ?, ?, ?, ?)`,
      ).bind(jtiOrgB, orgB.userId, orgB.username, orgB.clientId, `at-orgb-${suffix}`, issuedAt, expiresAt, `fam-b-${suffix}`),
    ]);

    try {
      // Unauthenticated redirects
      const unauth = await fetchWorker(new Request(`${issuer}/admin/sessions`, { redirect: "manual" }));
      expect(unauth.status).toBe(303);

      // Org A sees its own sessions and not Org B's client
      const pageA = await fetchWorker(new Request(`${issuer}/admin/sessions`, { headers: { cookie: orgA.cookie } }));
      expect(pageA.status).toBe(200);
      const htmlA = await pageA.text();
      expect(htmlA).toContain("Active sessions");
      expect(htmlA).toContain(orgA.clientId);
      expect(htmlA).not.toContain(orgB.clientId);

      // Cross-tenant single revoke denied (404)
      const crossSingle = await fetchWorker(
        formRequest("/admin/sessions?/revokeSession", { jti: jtiOrgB }, orgA.cookie),
      );
      expect(crossSingle.status).toBe(404);

      // Cross-tenant client revoke denied (404)
      const crossClient = await fetchWorker(
        formRequest("/admin/sessions?/revokeClientSessions", { clientId: orgB.clientId }, orgA.cookie),
      );
      expect(crossClient.status).toBe(404);

      // Single session revoke succeeds and records revoked access token
      const revokeSingle = await fetchWorker(
        formRequest("/admin/sessions?/revokeSession", { jti: jtiSingle }, orgA.cookie),
      );
      expect(revokeSingle.status).toBe(200);

      const singleRow = await env.DB.prepare("SELECT revoked_at FROM refresh_tokens WHERE jti = ?")
        .bind(jtiSingle)
        .first<{ revoked_at: string | null }>();
      expect(singleRow?.revoked_at).toBeTruthy();

      const revokedAtRow = await env.DB.prepare("SELECT jti FROM revoked_access_tokens WHERE jti = ?")
        .bind(atSingle)
        .first<{ jti: string }>();
      expect(revokedAtRow?.jti).toBe(atSingle);

      // User bulk revoke revokes remaining Org A tokens for that user
      const revokeUser = await fetchWorker(
        formRequest("/admin/sessions?/revokeUserSessions", { userId: orgA.userId }, orgA.cookie),
      );
      expect(revokeUser.status).toBe(200);

      const remainingA = await env.DB.prepare(
        "SELECT COUNT(*) AS count FROM refresh_tokens WHERE client_id = ? AND revoked_at IS NULL",
      )
        .bind(orgA.clientId)
        .first<{ count: number }>();
      expect(remainingA?.count).toBe(0);

      // Org B token remains active
      const remainingB = await env.DB.prepare(
        "SELECT COUNT(*) AS count FROM refresh_tokens WHERE jti = ? AND revoked_at IS NULL",
      )
        .bind(jtiOrgB)
        .first<{ count: number }>();
      expect(remainingB?.count).toBe(1);

      // Org B can revoke its own client sessions
      const revokeClientB = await fetchWorker(
        formRequest("/admin/sessions?/revokeClientSessions", { clientId: orgB.clientId }, orgB.cookie),
      );
      expect(revokeClientB.status).toBe(200);

      const remainingBAfter = await env.DB.prepare(
        "SELECT COUNT(*) AS count FROM refresh_tokens WHERE jti = ? AND revoked_at IS NULL",
      )
        .bind(jtiOrgB)
        .first<{ count: number }>();
      expect(remainingBAfter?.count).toBe(0);
    } finally {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM organization_audit_events WHERE organization_id IN (?, ?)").bind(
          orgA.orgId,
          orgB.orgId,
        ),
        env.DB.prepare("DELETE FROM revoked_access_tokens WHERE jti IN (?, ?, ?, ?)").bind(
          atSingle,
          `at-user1-${suffix}`,
          `at-client1-${suffix}`,
          `at-orgb-${suffix}`,
        ),
        env.DB.prepare("DELETE FROM oauth_clients WHERE client_id IN (?, ?)").bind(orgA.clientId, orgB.clientId),
        env.DB.prepare("DELETE FROM organizations WHERE id IN (?, ?)").bind(orgA.orgId, orgB.orgId),
        env.DB.prepare("DELETE FROM users WHERE id IN (?, ?)").bind(orgA.userId, orgB.userId),
      ]);
    }
  });
});
