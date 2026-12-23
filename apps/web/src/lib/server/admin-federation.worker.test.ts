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

async function seedAdmin(suffix: string, label: string) {
  const orgId = crypto.randomUUID();
  const orgSlug = `fed-${label}-${suffix}`;
  const userId = crypto.randomUUID();
  const username = `fed-admin-${label}-${suffix}`;
  const membershipId = crypto.randomUUID();
  const roleId = crypto.randomUUID();
  const password = "FedTestPassword123!";
  const passwordHash = await hashPassword(password);

  await env.DB.batch([
    env.DB.prepare("INSERT INTO organizations (id, slug, name) VALUES (?, ?, ?)").bind(
      orgId,
      orgSlug,
      `Fed ${label}`,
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
  ]);

  const loginRes = await fetchWorker(formRequest("/admin/login?/password", { username, password }));
  const loginCookie = extractCookieHeader(loginRes);
  if (!loginCookie) throw new Error(`Login failed for ${username} (status ${loginRes.status})`);

  return { orgId, orgSlug, userId, cookie: `${loginCookie}; af_organization=${orgSlug}` };
}

describe("upstream OIDC federation admin contract", () => {
  it("encrypts client secrets at rest, enforces slug uniqueness, isolates tenants, and audits mutations", async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const orgA = await seedAdmin(suffix, "a");
    const orgB = await seedAdmin(suffix, "b");
    const rawSecret = `super-secret-idp-${suffix}`;

    try {
      // Unauthenticated redirects
      const unauth = await fetchWorker(
        new Request(`${issuer}/admin/federation`, { redirect: "manual" }),
      );
      expect(unauth.status).toBe(303);

      // Create provider in Org A
      const createRes = await fetchWorker(
        formRequest(
          "/admin/federation?/create",
          {
            slug: "google",
            name: "Google Workspace",
            issuerUrl: "https://accounts.google.com",
            clientId: `google-client-${suffix}`,
            clientSecret: rawSecret,
            scopes: "openid profile email",
            enabled: "on",
          },
          orgA.cookie,
        ),
      );
      expect(createRes.status).toBe(200);

      // Verify secret is encrypted in D1 and never stored in plaintext
      const row = await env.DB.prepare(
        "SELECT id, client_secret_encrypted FROM organization_identity_providers WHERE organization_id = ? AND slug = 'google'",
      )
        .bind(orgA.orgId)
        .first<{ id: string; client_secret_encrypted: string }>();
      expect(row?.client_secret_encrypted).toMatch(/^v1\./);
      expect(row?.client_secret_encrypted).not.toContain(rawSecret);
      if (!row) throw new Error("Provider row missing");

      // HTML page never leaks plaintext or ciphertext
      const pageA = await fetchWorker(
        new Request(`${issuer}/admin/federation`, { headers: { cookie: orgA.cookie } }),
      );
      expect(pageA.status).toBe(200);
      const htmlA = await pageA.text();
      expect(htmlA).toContain("Google Workspace");
      expect(htmlA).not.toContain(rawSecret);
      expect(htmlA).not.toContain(row.client_secret_encrypted);

      // Duplicate slug in same org returns 409
      const dupRes = await fetchWorker(
        formRequest(
          "/admin/federation?/create",
          {
            slug: "google",
            name: "Duplicate",
            issuerUrl: "https://accounts.google.com",
            clientId: "dup-client",
            clientSecret: "another-secret",
            scopes: "openid",
          },
          orgA.cookie,
        ),
      );
      expect(dupRes.status).toBe(409);

      // Cross-tenant delete denied (404)
      const crossDelete = await fetchWorker(
        formRequest("/admin/federation?/delete", { providerId: row.id }, orgB.cookie),
      );
      expect(crossDelete.status).toBe(404);

      // Audit event exists and does not contain rawSecret
      const auditRow = await env.DB.prepare(
        "SELECT action, metadata_json FROM organization_audit_events WHERE organization_id = ? AND action = 'idp.created'",
      )
        .bind(orgA.orgId)
        .first<{ action: string; metadata_json: string }>();
      expect(auditRow?.action).toBe("idp.created");
      expect(auditRow?.metadata_json).not.toContain(rawSecret);

      // Valid delete succeeds
      const deleteRes = await fetchWorker(
        formRequest("/admin/federation?/delete", { providerId: row.id }, orgA.cookie),
      );
      expect(deleteRes.status).toBe(200);
    } finally {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM organization_audit_events WHERE organization_id IN (?, ?)").bind(
          orgA.orgId,
          orgB.orgId,
        ),
        env.DB.prepare("DELETE FROM organizations WHERE id IN (?, ?)").bind(orgA.orgId, orgB.orgId),
        env.DB.prepare("DELETE FROM users WHERE id IN (?, ?)").bind(orgA.userId, orgB.userId),
      ]);
    }
  });
});
