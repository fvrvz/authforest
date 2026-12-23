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
  const orgSlug = `audit-${label}-${suffix}`;
  const userId = crypto.randomUUID();
  const username = `audit-admin-${label}-${suffix}`;
  const membershipId = crypto.randomUUID();
  const roleId = crypto.randomUUID();
  const password = "AuditTestPassword123!";
  const passwordHash = await hashPassword(password);

  await env.DB.batch([
    env.DB.prepare("INSERT INTO organizations (id, slug, name) VALUES (?, ?, ?)").bind(
      orgId,
      orgSlug,
      `Audit ${label}`,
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

  return { orgId, orgSlug, userId, username, cookie: `${loginCookie}; af_organization=${orgSlug}` };
}

describe("admin audit logs Worker contract", () => {
  it("records admin mutations and isolates audit events per organization", async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const orgA = await seedAdmin(suffix, "a");
    const orgB = await seedAdmin(suffix, "b");
    const groupName = `AuditTeam-${suffix}`;

    try {
      const unauth = await fetchWorker(
        new Request(`${issuer}/admin/audit-logs`, { redirect: "manual" }),
      );
      expect(unauth.status).toBe(303);

      const createGroupRes = await fetchWorker(
        formRequest(
          "/admin/groups?/createGroup",
          { name: groupName, description: "Audited group" },
          orgA.cookie,
        ),
      );
      expect(createGroupRes.status).toBe(200);

      const auditA = await fetchWorker(
        new Request(`${issuer}/admin/audit-logs`, { headers: { cookie: orgA.cookie } }),
      );
      expect(auditA.status).toBe(200);
      const htmlA = await auditA.text();
      expect(htmlA).toContain("group.created");
      expect(htmlA).toContain(groupName);
      expect(htmlA).toContain(orgA.username);

      const auditB = await fetchWorker(
        new Request(`${issuer}/admin/audit-logs`, { headers: { cookie: orgB.cookie } }),
      );
      expect(auditB.status).toBe(200);
      const htmlB = await auditB.text();
      expect(htmlB).not.toContain(groupName);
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
