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

async function seedAdminSession(username: string, orgId: string, orgSlug: string) {
  const userId = crypto.randomUUID();
  const membershipId = crypto.randomUUID();
  const roleId = crypto.randomUUID();
  const password = "GroupTestPassword123!";
  const passwordHash = await hashPassword(password);

  await env.DB.batch([
    env.DB.prepare("INSERT INTO organizations (id, slug, name) VALUES (?, ?, ?)").bind(
      orgId,
      orgSlug,
      `Org ${orgSlug}`,
    ),
    env.DB.prepare(
      "INSERT INTO users (id, username, email, password_hash, first_name, last_name) VALUES (?, ?, ?, ?, 'Admin', 'User')",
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

  const loginRes = await fetchWorker(
    formRequest("/admin/login?/password", { username, password }),
  );
  const loginCookie = extractCookieHeader(loginRes);
  if (!loginCookie) throw new Error(`Login failed for ${username} (status ${loginRes.status})`);

  return { userId, membershipId, cookie: `${loginCookie}; af_organization=${orgSlug}` };
}

describe("admin groups Worker contract", () => {
  it("supports group CRUD, duplicate conflict, member assignment, and cross-tenant isolation", async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const orgAId = crypto.randomUUID();
    const orgBId = crypto.randomUUID();
    const orgASlug = `groups-a-${suffix}`;
    const orgBSlug = `groups-b-${suffix}`;

    const adminA = await seedAdminSession(`grp-admin-a-${suffix}`, orgAId, orgASlug);
    const adminB = await seedAdminSession(`grp-admin-b-${suffix}`, orgBId, orgBSlug);

    try {
      // Unauthenticated access redirects to login
      const unauth = await fetchWorker(
        new Request(`${issuer}/admin/groups`, { redirect: "manual" }),
      );
      expect(unauth.status).toBe(303);

      // Authenticated GET renders the table and Create group CTA
      const pageRes = await fetchWorker(
        new Request(`${issuer}/admin/groups`, { headers: { cookie: adminA.cookie } }),
      );
      expect(pageRes.status).toBe(200);
      const html = await pageRes.text();
      expect(html).toContain("Organization groups");
      expect(html).toContain("Create group");

      // Create group in Org A
      const createRes = await fetchWorker(
        formRequest(
          "/admin/groups?/createGroup",
          { name: "Engineering", description: "Core engineers" },
          adminA.cookie,
        ),
      );
      expect(createRes.status).toBe(200);

      const groupA = await env.DB.prepare(
        "SELECT id, name, description FROM organization_groups WHERE organization_id = ? AND name = 'Engineering'",
      )
        .bind(orgAId)
        .first<{ id: string; name: string; description: string }>();
      expect(groupA).toMatchObject({ name: "Engineering", description: "Core engineers" });
      if (!groupA) throw new Error("Group A was not created");

      // Duplicate name in Org A returns 409
      const dupRes = await fetchWorker(
        formRequest(
          "/admin/groups?/createGroup",
          { name: "Engineering", description: "Duplicate" },
          adminA.cookie,
        ),
      );
      expect(dupRes.status).toBe(409);

      // Cross-tenant update by Org B denied (404)
      const crossUpdate = await fetchWorker(
        formRequest(
          "/admin/groups?/updateGroup",
          { groupId: groupA.id, name: "Hijacked", description: "" },
          adminB.cookie,
        ),
      );
      expect(crossUpdate.status).toBe(404);

      // Cross-tenant member add denied (Org B member into Org A group)
      const crossMember = await fetchWorker(
        formRequest(
          "/admin/groups?/addMember",
          { groupId: groupA.id, membershipId: adminB.membershipId },
          adminA.cookie,
        ),
      );
      expect(crossMember.status).toBe(404);

      // Valid member add + duplicate conflict
      const addRes = await fetchWorker(
        formRequest(
          "/admin/groups?/addMember",
          { groupId: groupA.id, membershipId: adminA.membershipId },
          adminA.cookie,
        ),
      );
      expect(addRes.status).toBe(200);

      const dupMemberRes = await fetchWorker(
        formRequest(
          "/admin/groups?/addMember",
          { groupId: groupA.id, membershipId: adminA.membershipId },
          adminA.cookie,
        ),
      );
      expect(dupMemberRes.status).toBe(409);

      // Update group in Org A
      const updateRes = await fetchWorker(
        formRequest(
          "/admin/groups?/updateGroup",
          { groupId: groupA.id, name: "Platform", description: "Platform team" },
          adminA.cookie,
        ),
      );
      expect(updateRes.status).toBe(200);

      const updatedGroup = await env.DB.prepare(
        "SELECT name, description FROM organization_groups WHERE id = ?",
      )
        .bind(groupA.id)
        .first<{ name: string; description: string }>();
      expect(updatedGroup).toEqual({ name: "Platform", description: "Platform team" });

      // Remove member
      const removeRes = await fetchWorker(
        formRequest(
          "/admin/groups?/removeMember",
          { groupId: groupA.id, membershipId: adminA.membershipId },
          adminA.cookie,
        ),
      );
      expect(removeRes.status).toBe(200);

      // Wrong confirmation returns 400
      const badDelete = await fetchWorker(
        formRequest(
          "/admin/groups?/deleteGroup",
          { groupId: groupA.id, confirmation: "Wrong" },
          adminA.cookie,
        ),
      );
      expect(badDelete.status).toBe(400);

      // Cross-tenant delete denied (404)
      const crossDelete = await fetchWorker(
        formRequest(
          "/admin/groups?/deleteGroup",
          { groupId: groupA.id, confirmation: "Platform" },
          adminB.cookie,
        ),
      );
      expect(crossDelete.status).toBe(404);

      // Valid delete succeeds
      const deleteRes = await fetchWorker(
        formRequest(
          "/admin/groups?/deleteGroup",
          { groupId: groupA.id, confirmation: "Platform" },
          adminA.cookie,
        ),
      );
      expect(deleteRes.status).toBe(200);

      const remaining = await env.DB.prepare("SELECT id FROM organization_groups WHERE id = ?")
        .bind(groupA.id)
        .first();
      expect(remaining).toBeNull();
    } finally {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM organization_audit_events WHERE organization_id IN (?, ?)").bind(
          orgAId,
          orgBId,
        ),
        env.DB.prepare("DELETE FROM organizations WHERE id IN (?, ?)").bind(orgAId, orgBId),
        env.DB.prepare("DELETE FROM users WHERE id IN (?, ?)").bind(adminA.userId, adminB.userId),
      ]);
    }
  });
});
