/// <reference types="@cloudflare/vitest-plugin/types" />

import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import { withFrameworkRequest } from "void/_env";
import { verifyPassword } from "#server/crypto";

const issuer = "https://identity.example.test";
const bootstrapUsername = "worker-bootstrap-admin";
const bootstrapEmail = "worker-bootstrap-admin@example.test";
const bootstrapPassword = "worker-only-test-password";

function authorizationRequest(): Request {
  const url = new URL("/oauth2/authorize", issuer);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", "unregistered-test-client");
  url.searchParams.set("redirect_uri", "https://client.example.test/callback");
  url.searchParams.set("scope", "openid");
  url.searchParams.set("state", "seed-test");
  url.searchParams.set("code_challenge", "A".repeat(43));
  url.searchParams.set("code_challenge_method", "S256");
  return new Request(url);
}

function fetchWorker(request: Request): Promise<Response> {
  return withFrameworkRequest(env, () => exports.default.fetch(request));
}

describe("production-like bootstrap seeding", () => {
  it("creates the bootstrap admin without redirect configuration and stays idempotent", async () => {
    const firstResponse = await fetchWorker(authorizationRequest());
    expect(firstResponse.status).toBe(400);

    const firstAdmin = await env.DB.prepare(
      `SELECT users.id, users.email, users.password_hash, roles.name AS role_name
       FROM users
       JOIN user_roles ON user_roles.user_id = users.id
       JOIN roles ON roles.id = user_roles.role_id
       WHERE users.username = ?`,
    )
      .bind(bootstrapUsername)
      .first<{
        id: string;
        email: string;
        password_hash: string;
        role_name: string;
      }>();

    expect(firstAdmin).toMatchObject({
      email: bootstrapEmail,
      role_name: "admin",
    });
    await expect(verifyPassword(bootstrapPassword, firstAdmin?.password_hash ?? "")).resolves.toBe(
      true,
    );

    const tenantAdmin = await env.DB.prepare(
      `SELECT organizations.slug, organization_memberships.id AS membership_id,
              organization_roles.name AS organization_role,
              platform_admins.user_id AS platform_admin_id
       FROM organization_memberships
       LEFT JOIN organizations ON organizations.id = organization_memberships.organization_id
       LEFT JOIN organization_membership_roles
         ON organization_membership_roles.membership_id = organization_memberships.id
        AND organization_membership_roles.organization_id = organization_memberships.organization_id
       LEFT JOIN organization_roles
         ON organization_roles.id = organization_membership_roles.role_id
        AND organization_roles.organization_id = organization_membership_roles.organization_id
       LEFT JOIN platform_admins ON platform_admins.user_id = organization_memberships.user_id
       WHERE organization_memberships.user_id = ?`,
    )
      .bind(firstAdmin?.id)
      .first<{
        slug: string;
        membership_id: string;
        organization_role: string | null;
        platform_admin_id: string | null;
      }>();
    expect(tenantAdmin).toMatchObject({
      slug: "authforest",
      organization_role: "admin",
      platform_admin_id: firstAdmin?.id,
    });

    const otherOrganizationId = crypto.randomUUID();
    const otherRoleId = crypto.randomUUID();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO organizations (id, slug, name) VALUES (?, ?, ?)").bind(
        otherOrganizationId,
        `test-${otherOrganizationId}`,
        "Tenant isolation test",
      ),
      env.DB.prepare(
        "INSERT INTO organization_roles (id, organization_id, name) VALUES (?, ?, ?)",
      ).bind(otherRoleId, otherOrganizationId, "cross-tenant-test"),
    ]);
    try {
      await expect(
        env.DB.prepare(
          `INSERT INTO organization_membership_roles (organization_id, membership_id, role_id)
           VALUES ('default-authforest', ?, ?)`,
        )
          .bind(tenantAdmin?.membership_id, otherRoleId)
          .run(),
      ).rejects.toThrow();
    } finally {
      await env.DB.prepare("DELETE FROM organization_roles WHERE id = ?").bind(otherRoleId).run();
      await env.DB.prepare("DELETE FROM organizations WHERE id = ?")
        .bind(otherOrganizationId)
        .run();
    }

    const secondResponse = await fetchWorker(authorizationRequest());
    expect(secondResponse.status).toBe(400);

    const adminCount = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM users WHERE username = ?",
    )
      .bind(bootstrapUsername)
      .first<{ count: number }>();
    expect(adminCount?.count).toBe(1);

    const clientCount = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM oauth_clients WHERE client_id = 'idp-admin-panel'",
    ).first<{ count: number }>();
    expect(clientCount?.count).toBe(0);
  });
});
