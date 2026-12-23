/// <reference types="@cloudflare/vitest-plugin/types" />

import * as v from "valibot";
import { createPrivateKey, sign } from "node:crypto";
import { isoCBOR, isoUint8Array } from "@simplewebauthn/server/helpers";
import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  jwtVerify,
  SignJWT,
  type JSONWebKeySet,
} from "jose";
import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import { withFrameworkRequest } from "void/_env";
import { hashOpaqueToken, hashPassword } from "#server/crypto";

const issuer = "https://identity.example.test";
const tokenResponseSchema = v.object({
  access_token: v.string(),
  id_token: v.string(),
  token_type: v.literal("Bearer"),
  expires_in: v.number(),
  scope: v.string(),
  refresh_token: v.optional(v.string()),
});

function fetchWorker(request: Request): Promise<Response> {
  return withFrameworkRequest(env, () => exports.default.fetch(request));
}

function formRequest(path: string, fields: Record<string, string>): Request {
  return new Request(`${issuer}${path}`, {
    method: "POST",
    redirect: "manual",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "cf-connecting-ip": "192.0.2.1",
      origin: issuer,
    },
    body: new URLSearchParams(fields),
  });
}

function cookieHeader(response: Response, names: ReadonlyArray<string>): string {
  const setCookie = response.headers.get("set-cookie") ?? "";
  return names
    .flatMap((name) => {
      const value = new RegExp(`(?:^|,\\s*)${name}=([^;,]*)`).exec(setCookie)?.[1];
      return value === undefined ? [] : [`${name}=${value}`];
    })
    .join("; ");
}

async function createCodeChallenge(verifier: string): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
  );
  return encodePasskeyBytes(digest);
}

function encodePasskeyBytes(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

async function actionOptions(response: Response): Promise<string> {
  expect(response.status).toBe(200);
  const result = v.parse(
    v.object({ type: v.literal("success"), data: v.string() }),
    await response.json(),
  );
  const values = v.parse(v.array(v.unknown()), JSON.parse(result.data));
  const root = v.parse(v.object({ options: v.number() }), values[0]);
  const options = v.parse(v.object({ challenge: v.number() }), values[root.options]);
  return v.parse(v.string(), values[options.challenge]);
}

describe("OIDC Worker contract", () => {
  it("enforces client login methods and admin access on the server", async () => {
    const suffix = crypto.randomUUID();
    const clientId = `method-client-${suffix}`;
    const redirectUri = "https://clicure.example.test/callback";
    await env.DB.prepare(
      `INSERT INTO oauth_clients (
        id, client_id, client_name, client_type, redirect_uris_json, scopes, grant_types
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        suffix,
        clientId,
        "Method test",
        "public",
        JSON.stringify([redirectUri]),
        "openid",
        "authorization_code",
      )
      .run();
    await env.DB.prepare(
      "INSERT INTO organization_clients (client_id, organization_id) VALUES (?, 'default-authforest')",
    )
      .bind(clientId)
      .run();
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid",
      code_challenge_method: "S256",
      code_challenge: "v".repeat(43),
    });
    const path = `/oauth2/authorize?${params}`;
    const disabledPasskey = await fetchWorker(formRequest(path, { _action: "passkeyOptions" }));
    expect(disabledPasskey.status).toBe(403);
    await env.DB.prepare(
      "UPDATE oauth_clients SET password_login_enabled = 0, passkey_login_enabled = 1 WHERE client_id = ?",
    )
      .bind(clientId)
      .run();
    const disabledPassword = await fetchWorker(
      formRequest(path, {
        username: "test",
        password: "test",
        consent: "true",
      }),
    );
    expect(disabledPassword.status).toBe(403);
    const options = await fetchWorker(formRequest(path, { _action: "passkeyOptions" }));
    expect(options.status).toBe(200);
    expect(options.headers.get("set-cookie")).toContain("af_passkey_login=");
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE oauth_clients SET password_login_enabled = 1, passkey_login_enabled = 1 WHERE client_id = ?",
      ).bind(clientId),
      env.DB.prepare(
        "UPDATE organization_auth_policies SET password_allowed = 0, passkey_allowed = 1 WHERE organization_id = 'default-authforest'",
      ),
    ]);
    expect(
      (await fetchWorker(formRequest(path, { username: "test", password: "test" }))).status,
    ).toBe(403);
    const passkeyAllowedByPolicy = await fetchWorker(
      formRequest(path, { _action: "passkeyOptions" }),
    );
    expect(passkeyAllowedByPolicy.status).toBe(200);
    await env.DB.prepare(
      "UPDATE organization_auth_policies SET passkey_allowed = 0 WHERE organization_id = 'default-authforest'",
    ).run();
    const passkeyDeniedByPolicy = await fetchWorker(
      formRequest(path, { _action: "passkeyOptions" }),
    );
    expect(passkeyDeniedByPolicy.status).toBe(403);
    await env.DB.prepare(
      "UPDATE organization_auth_policies SET password_allowed = 1, passkey_allowed = 1 WHERE organization_id = 'default-authforest'",
    ).run();
    const admin = await fetchWorker(new Request(`${issuer}/admin/clients`, { redirect: "manual" }));
    expect(admin.status).toBe(303);
    expect(admin.headers.get("location")).toBe("/admin/login");
    const overview = await fetchWorker(
      new Request(`${issuer}/admin/overview`, { redirect: "manual" }),
    );
    expect(overview.status).toBe(303);
    expect(overview.headers.get("location")).toBe("/admin/login");
    const unauthorized = await fetchWorker(formRequest("/admin/clients/new?/create", {}));
    expect(unauthorized.status).toBe(403);
  });

  it("scopes organization administration and verifies the selected organization on each request", async () => {
    const suffix = crypto.randomUUID();
    const userId = `tenant-admin-${suffix}`;
    const username = `tenant-admin-${suffix}`;
    const password = `tenant-password-${suffix}`;
    const organizationA = {
      id: `tenant-a-${suffix}`,
      slug: `tenant-a-${suffix}`,
      name: `Tenant A ${suffix}`,
      roleId: `tenant-a-admin-${suffix}`,
      membershipId: `tenant-a-membership-${suffix}`,
      clientId: `tenant-a-client-${suffix}`,
    };
    const organizationB = {
      id: `tenant-b-${suffix}`,
      slug: `tenant-b-${suffix}`,
      name: `Tenant B ${suffix}`,
      roleId: `tenant-b-admin-${suffix}`,
      membershipId: `tenant-b-membership-${suffix}`,
      clientId: `tenant-b-client-${suffix}`,
    };
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO users (id, username, email, password_hash) VALUES (?, ?, ?, ?)",
      ).bind(userId, username, `${username}@example.test`, await hashPassword(password)),
      ...[organizationA, organizationB].flatMap((organization) => [
        env.DB.prepare(
          "INSERT INTO organizations (id, slug, name, status) VALUES (?, ?, ?, 'active')",
        ).bind(organization.id, organization.slug, organization.name),
        env.DB.prepare(
          "INSERT INTO organization_roles (id, organization_id, name) VALUES (?, ?, 'admin')",
        ).bind(organization.roleId, organization.id),
        env.DB.prepare(
          `INSERT INTO organization_memberships (id, organization_id, user_id, created_by)
           VALUES (?, ?, ?, 'worker-test')`,
        ).bind(organization.membershipId, organization.id, userId),
        env.DB.prepare(
          `INSERT INTO organization_membership_roles (organization_id, membership_id, role_id)
           VALUES (?, ?, ?)`,
        ).bind(organization.id, organization.membershipId, organization.roleId),
        env.DB.prepare(
          `INSERT INTO oauth_clients (id, client_id, client_name, client_type)
           VALUES (?, ?, ?, 'public')`,
        ).bind(`client-record-${organization.id}`, organization.clientId, organization.name),
        env.DB.prepare(
          "INSERT INTO organization_clients (client_id, organization_id) VALUES (?, ?)",
        ).bind(organization.clientId, organization.id),
      ]),
    ]);
    const loginRequest = formRequest("/admin/login?/password", { username, password });
    loginRequest.headers.set("accept", "text/html");
    const login = await fetchWorker(loginRequest);
    expect(login.status).toBe(303);
    expect(login.headers.get("location")).toBe("/admin/overview");
    const sessionCookie = cookieHeader(login, ["af_session"]);
    if (!sessionCookie) throw new Error("Missing tenant administrator session cookie");

    const selector = await fetchWorker(
      new Request(`${issuer}/admin`, {
        headers: { cookie: sessionCookie },
        redirect: "manual",
      }),
    );
    expect(selector.status).toBe(303);
    expect(selector.headers.get("location")).toBe("/admin/overview");
    const tenantOptions = await fetchWorker(
      new Request(`${issuer}/api/admin/organizations`, { headers: { cookie: sessionCookie } }),
    );
    expect(tenantOptions.status).toBe(200);
    await expect(tenantOptions.json()).resolves.toMatchObject({
      organizations: expect.arrayContaining([
        { name: organizationA.name, slug: organizationA.slug },
        { name: organizationB.name, slug: organizationB.slug },
      ]),
      canCreateOrganization: false,
    });
    const forbiddenOrganizationPage = await fetchWorker(
      new Request(`${issuer}/admin/organizations/new`, { headers: { cookie: sessionCookie } }),
    );
    expect(forbiddenOrganizationPage.status).toBe(403);

    const selected = await fetchWorker(
      new Request(`${issuer}/admin/${organizationB.slug}`, {
        headers: { cookie: sessionCookie },
        redirect: "manual",
      }),
    );
    expect(selected.status).toBe(303);
    expect(selected.headers.get("location")).toBe("/admin/overview");
    const activeCookie = selected.headers.get("set-cookie")?.split(";", 1)[0];
    if (!activeCookie) throw new Error("Missing selected organization cookie");
    const tenantBCookies = `${sessionCookie}; ${activeCookie}`;

    const overviewPage = await fetchWorker(
      new Request(`${issuer}/admin/overview`, { headers: { cookie: tenantBCookies } }),
    );
    expect(overviewPage.status).toBe(200);
    const overviewHtml = await overviewPage.text();
    expect(overviewHtml).toContain(organizationB.name);
    expect(overviewHtml).toContain("Organization overview");
    const metricValues = Array.from(
      overviewHtml.matchAll(/class="metric-value[^"]*">(\d+)<\/p>/g),
      ([, value]) => value,
    );
    expect(metricValues).toEqual(["1", "1", "1", "0", "0"]);

    const clientsPage = await fetchWorker(
      new Request(`${issuer}/admin/clients`, { headers: { cookie: tenantBCookies } }),
    );
    expect(clientsPage.status).toBe(200);
    const clientsHtml = await clientsPage.text();
    expect(clientsHtml).toContain(organizationB.name);
    expect(clientsHtml).not.toContain(organizationA.clientId);

    const globalProfileUpdate = formRequest("/admin/users?/update", {
      userId,
      email: `changed-${username}@example.test`,
      firstName: "Changed",
      lastName: "Profile",
    });
    globalProfileUpdate.headers.set("cookie", tenantBCookies);
    expect((await fetchWorker(globalProfileUpdate)).status).toBe(403);

    const globalCredentialInvite = formRequest("/admin/users?/invite", { userId });
    globalCredentialInvite.headers.set("cookie", tenantBCookies);
    expect((await fetchWorker(globalCredentialInvite)).status).toBe(403);

    const crossTenantDetail = await fetchWorker(
      new Request(`${issuer}/admin/clients/${encodeURIComponent(organizationA.clientId)}`, {
        headers: { cookie: tenantBCookies },
      }),
    );
    expect(crossTenantDetail.status).toBe(404);

    const crossTenantDelete = formRequest(
      `/admin/clients/${encodeURIComponent(organizationA.clientId)}?/delete`,
      {
      clientId: organizationA.clientId,
        confirmation: `DELETE ${organizationA.clientId}`,
      },
    );
    crossTenantDelete.headers.set("cookie", tenantBCookies);
    crossTenantDelete.headers.set("accept", "text/html");
    expect((await fetchWorker(crossTenantDelete)).status).toBe(404);
    expect(
      await env.DB.prepare("SELECT client_id FROM oauth_clients WHERE client_id = ?")
        .bind(organizationA.clientId)
        .first(),
    ).not.toBeNull();

    const forgedOrganization = await fetchWorker(
      new Request(`${issuer}/admin/clients`, {
        headers: { cookie: `${sessionCookie}; af_organization=not-authorized` },
        redirect: "manual",
      }),
    );
    expect(forgedOrganization.status).toBe(303);
    expect(forgedOrganization.headers.get("location")).toBe("/admin");

    await env.DB.batch([
      env.DB.prepare("DELETE FROM organizations WHERE id = ?").bind(organizationA.id),
      env.DB.prepare("DELETE FROM organizations WHERE id = ?").bind(organizationB.id),
      env.DB.prepare("DELETE FROM users WHERE id = ?").bind(userId),
    ]);
  });

  it("rejects authorization-code exchange without active membership in the client organization", async () => {
    const suffix = crypto.randomUUID();
    const clientId = `membership-client-${suffix}`;
    const userId = `membership-user-${suffix}`;
    const username = `membership-user-${suffix}`;
    const redirectUri = "https://app.example.test/callback";
    const code = `membership-code-${suffix}`;
    const verifier = "m".repeat(43);
    const challenge = await createCodeChallenge(verifier);
    const now = new Date();

    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO users (id, username, email, password_hash) VALUES (?, ?, ?, 'unused')",
      ).bind(userId, username, `${username}@example.test`),
      env.DB.prepare(
        `INSERT INTO oauth_clients
         (id, client_id, client_name, client_type, redirect_uris_json, scopes, grant_types)
         VALUES (?, ?, 'Membership test', 'public', ?, 'openid', 'authorization_code')`,
      ).bind(`membership-record-${suffix}`, clientId, JSON.stringify([redirectUri])),
      env.DB.prepare(
        "INSERT INTO organization_clients (client_id, organization_id) VALUES (?, 'default-authforest')",
      ).bind(clientId),
      env.DB.prepare(
        `INSERT INTO authorization_codes (
           code_hash, client_id, user_id, username, redirect_uri, scope, nonce,
           code_challenge, code_challenge_method, issued_at, expires_at
         ) VALUES (?, ?, ?, ?, ?, 'openid', '', ?, 'S256', ?, ?)`,
      ).bind(
        await hashOpaqueToken(code),
        clientId,
        userId,
        username,
        redirectUri,
        challenge,
        now.toISOString(),
        new Date(now.getTime() + 5 * 60_000).toISOString(),
      ),
    ]);

    const exchange = () =>
      fetchWorker(
        formRequest("/oauth2/token", {
          grant_type: "authorization_code",
          code,
          redirect_uri: redirectUri,
          code_verifier: verifier,
          client_id: clientId,
        }),
      );
    const denied = await exchange();
    expect(denied.status).toBe(400);
    await expect(denied.json()).resolves.toMatchObject({ error: "invalid_grant" });

    const membershipId = `membership-${suffix}`;
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO organization_memberships
         (id, organization_id, user_id, created_by)
         VALUES (?, 'default-authforest', ?, 'worker-test')`,
      ).bind(membershipId, userId),
      env.DB.prepare(
        `INSERT INTO organization_membership_roles (organization_id, membership_id, role_id)
         SELECT 'default-authforest', ?, id FROM organization_roles
         WHERE organization_id = 'default-authforest' AND name = 'user'`,
      ).bind(membershipId),
    ]);
    const replay = await exchange();
    expect(replay.status).toBe(400);
    await expect(replay.json()).resolves.toMatchObject({ error: "invalid_grant" });
  });

  it("allows administrators to sign in directly and protects the management page", async () => {
    const suffix = crypto.randomUUID();
    const userId = `admin-login-${suffix}`;
    const username = `admin-${suffix}`;
    const password = "worker-admin-password";
    await env.DB.prepare("INSERT OR IGNORE INTO roles (id, name) VALUES (?, 'admin')")
      .bind(`admin-role-${suffix}`)
      .run();
    await env.DB.prepare(
      "INSERT INTO users (id, username, email, password_hash) VALUES (?, ?, ?, ?)",
    )
      .bind(userId, username, `${username}@example.test`, await hashPassword(password))
      .run();
    await env.DB.prepare(
      "INSERT INTO user_roles (user_id, role_id) SELECT ?, id FROM roles WHERE name = 'admin'",
    )
      .bind(userId)
      .run();
    const membershipId = `default-${userId}`;
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO organization_memberships
         (id, organization_id, user_id, created_by, joined_at)
         VALUES (?, 'default-authforest', ?, 'worker-test', datetime('now'))`,
      ).bind(membershipId, userId),
      env.DB.prepare(
        `INSERT INTO organization_membership_roles (organization_id, membership_id, role_id)
         SELECT 'default-authforest', ?, 'default-' || user_roles.role_id
         FROM user_roles
         WHERE user_roles.user_id = ?`,
      ).bind(membershipId, userId),
      env.DB.prepare(
        "INSERT INTO platform_admins (user_id, created_by) VALUES (?, 'worker-test')",
      ).bind(userId),
    ]);

    const loginRequest = formRequest("/admin/login?/password", { username, password });
    loginRequest.headers.set("accept", "text/html");
    const unauthenticatedOptions = await fetchWorker(
      new Request(`${issuer}/api/admin/organizations`),
    );
    expect(unauthenticatedOptions.status).toBe(401);

    const login = await fetchWorker(loginRequest);
    expect(login.status).toBe(303);
    expect(login.headers.get("location")).toBe("/admin/overview");
    const sessionCookie = cookieHeader(login, ["af_session"]);
    const organizationSelection = await fetchWorker(
      new Request(`${issuer}/admin/authforest`, {
        headers: { cookie: sessionCookie },
        redirect: "manual",
      }),
    );
    expect(organizationSelection.status).toBe(303);
    expect(organizationSelection.headers.get("location")).toBe("/admin/overview");
    const activeOrganizationCookie = cookieHeader(organizationSelection, ["af_organization"]);
    const cookie = `${sessionCookie}; ${activeOrganizationCookie}`;
    expect(cookie).toContain("af_session=");
    expect(cookie).toContain("af_organization=authforest");
    if (!cookie) throw new Error("Missing admin session cookie");

    const switchPage = await fetchWorker(
      new Request(`${issuer}/admin`, { headers: { cookie }, redirect: "manual" }),
    );
    expect(switchPage.status).toBe(303);
    expect(switchPage.headers.get("location")).toBe("/admin/overview");

    const organizationOptions = await fetchWorker(
      new Request(`${issuer}/api/admin/organizations`, { headers: { cookie } }),
    );
    expect(organizationOptions.status).toBe(200);
    await expect(organizationOptions.json()).resolves.toMatchObject({
      organizations: [{ name: "AuthForest", slug: "authforest" }],
      canCreateOrganization: true,
    });

    const usersPage = await fetchWorker(
      new Request(`${issuer}/admin/users`, { headers: { cookie } }),
    );
    expect(usersPage.status).toBe(200);
    const usersHtml = await usersPage.text();
    expect(usersHtml).toContain("<title>Users — AuthForest</title>");
    expect(usersHtml).toContain("Organization users");
    expect(usersHtml).toContain("Create user");

    const rolesPage = await fetchWorker(
      new Request(`${issuer}/admin/roles`, { headers: { cookie } }),
    );
    expect(rolesPage.status).toBe(200);
    expect(await rolesPage.text()).toContain("Organization roles");

    const groupsPage = await fetchWorker(
      new Request(`${issuer}/admin/groups`, { headers: { cookie } }),
    );
    expect(groupsPage.status).toBe(200);
    const groupsHtml = await groupsPage.text();
    expect(groupsHtml).toContain("Organization groups");
    expect(groupsHtml).toContain("Create group");

    const roleName = `auditor-${suffix}`;
    const createRole = formRequest("/admin/roles?/createRole", {
      name: roleName,
      description: "Worker test role",
    });
    createRole.headers.set("cookie", cookie);
    createRole.headers.set("accept", "text/html");
    expect((await fetchWorker(createRole)).status).toBe(200);
    const createdRole = await env.DB.prepare(
      "SELECT id FROM organization_roles WHERE organization_id = 'default-authforest' AND name = ?",
    )
      .bind(roleName)
      .first<{ id: string }>();
    if (!createdRole) throw new Error("Role creation did not persist");
    const updatedRoleName = `${roleName}-updated`;
    const updateRole = formRequest("/admin/roles?/updateRole", {
      roleId: createdRole.id,
      name: updatedRoleName,
      description: "Updated worker test role",
    });
    updateRole.headers.set("cookie", cookie);
    updateRole.headers.set("accept", "text/html");
    expect((await fetchWorker(updateRole)).status).toBe(200);
    const updatedRole = await env.DB.prepare(
      "SELECT name, description FROM organization_roles WHERE organization_id = 'default-authforest' AND id = ?",
    )
      .bind(createdRole.id)
      .first<{ name: string; description: string }>();
    expect(updatedRole).toEqual({
      name: updatedRoleName,
      description: "Updated worker test role",
    });
    const deleteRole = formRequest("/admin/roles?/deleteRole", {
      roleId: createdRole.id,
      confirmation: updatedRoleName,
    });
    deleteRole.headers.set("cookie", cookie);
    deleteRole.headers.set("accept", "text/html");
    expect((await fetchWorker(deleteRole)).status).toBe(200);

    const organizationSlug = `tenant-${suffix.slice(0, 8)}`;
    const createOrganizationPage = await fetchWorker(
      new Request(`${issuer}/admin/organizations/new`, { headers: { cookie } }),
    );
    expect(createOrganizationPage.status).toBe(200);
    expect(await createOrganizationPage.text()).toContain("Create organization");
    const createOrganization = formRequest("/admin/organizations/new?/create", {
      name: `Worker tenant ${suffix.slice(0, 8)}`,
      slug: organizationSlug,
    });
    createOrganization.headers.set("cookie", cookie);
    createOrganization.headers.set("accept", "text/html");
    const organizationCreated = await fetchWorker(createOrganization);
    expect(organizationCreated.status).toBe(303);
    expect(cookieHeader(organizationCreated, ["af_organization"])).toBe(
      `af_organization=${organizationSlug}`,
    );
    const provisionedOrganization = await env.DB.prepare(
      `SELECT organizations.id, organizations.name,
              (SELECT COUNT(*) FROM organization_memberships
               WHERE organization_memberships.organization_id = organizations.id) AS member_count,
              (SELECT COUNT(*) FROM organization_roles
               WHERE organization_roles.organization_id = organizations.id) AS role_count,
              (SELECT COUNT(*) FROM organization_auth_policies
               WHERE organization_auth_policies.organization_id = organizations.id) AS policy_count
       FROM organizations WHERE organizations.slug = ?`,
    )
      .bind(organizationSlug)
      .first<{
        id: string;
        name: string;
        member_count: number;
        role_count: number;
        policy_count: number;
      }>();
    expect(provisionedOrganization).toMatchObject({
      name: `Worker tenant ${suffix.slice(0, 8)}`,
      member_count: 1,
      role_count: 2,
      policy_count: 1,
    });

    const policyPage = await fetchWorker(
      new Request(`${issuer}/admin/authentication-policy`, { headers: { cookie } }),
    );
    expect(policyPage.status).toBe(200);
    expect(await policyPage.text()).toContain("Multi-factor authentication is not configurable");
    const savePolicy = formRequest("/admin/authentication-policy?/save", {
      passwordAllowed: "on",
      passkeyAllowed: "on",
      requireVerifiedEmail: "on",
    });
    savePolicy.headers.set("cookie", cookie);
    savePolicy.headers.set("accept", "text/html");
    expect((await fetchWorker(savePolicy)).status).toBe(200);
    const savedPolicy = await env.DB.prepare(
      `SELECT password_allowed, passkey_allowed, require_verified_email
       FROM organization_auth_policies WHERE organization_id = 'default-authforest'`,
    ).first<{
      password_allowed: number;
      passkey_allowed: number;
      require_verified_email: number;
    }>();
    expect(savedPolicy).toEqual({
      password_allowed: 1,
      passkey_allowed: 1,
      require_verified_email: 1,
    });
    const invalidPolicy = formRequest("/admin/authentication-policy?/save", {});
    invalidPolicy.headers.set("cookie", cookie);
    invalidPolicy.headers.set("accept", "text/html");
    expect((await fetchWorker(invalidPolicy)).status).toBe(400);

    const crossOrigin = formRequest("/admin/clients/new?/create", {});
    crossOrigin.headers.set("cookie", cookie);
    crossOrigin.headers.set("origin", "https://other.example.test");
    expect((await fetchWorker(crossOrigin)).status).toBe(403);
    const page = await fetchWorker(
      new Request(`${issuer}/admin/clients/new`, {
        headers: { cookie },
      }),
    );
    expect(page.status).toBe(200);
    const pageHtml = await page.text();
    const suggestedId = pageHtml.match(/<input[^>]*name="clientId"[^>]*value="([^"]+)"/)?.[1];
    expect(suggestedId).toMatch(/^[a-zA-Z0-9._~-]+$/);
    if (!suggestedId) throw new Error("Missing suggested client ID");
    const clientId = `admin-created-${suffix}`;
    const createRequest = formRequest("/admin/clients/new?/create", {
      clientId,
      clientName: "Admin-created client",
      clientType: "public",
      redirectUris: "http://localhost:5174/api/auth/callback/authforest",
      logoutUris: "http://localhost:5174/login",
      scopes: "openid profile email",
      password: "on",
    });
    createRequest.headers.set("cookie", cookie);
    createRequest.headers.set("accept", "text/html");
    const created = await fetchWorker(createRequest);
    expect(created.status, "create client").toBe(303);
    expect(created.headers.get("location")).toBe(
      `/admin/clients/${encodeURIComponent(clientId)}?created=1`,
    );
    const applicationSettings = await fetchWorker(
      new Request(`${issuer}/admin/clients/${encodeURIComponent(clientId)}`, {
        headers: { cookie },
      }),
    );
    expect(applicationSettings.status).toBe(200);
    expect(await applicationSettings.text()).toContain("Application details");
    const saveApplication = formRequest(
      `/admin/clients/${encodeURIComponent(clientId)}?/details`,
      {
        clientId,
        clientName: "Admin-created client updated",
        redirectUris: "http://localhost:5174/api/auth/callback/authforest",
        logoutUris: "http://localhost:5174/login",
        scopes: "openid profile email",
      },
    );
    saveApplication.headers.set("cookie", cookie);
    saveApplication.headers.set("accept", "text/html");
    expect((await fetchWorker(saveApplication)).status).toBe(200);
    const stored = await env.DB.prepare(
      "SELECT client_type, password_login_enabled, client_name FROM oauth_clients WHERE client_id = ?",
    )
      .bind(clientId)
      .first<{ client_type: string; password_login_enabled: number; client_name: string }>();
    expect(stored).toMatchObject({
      client_type: "public",
      password_login_enabled: 1,
      client_name: "Admin-created client updated",
    });
    const clientOrganization = await env.DB.prepare(
      "SELECT organization_id FROM organization_clients WHERE client_id = ?",
    )
      .bind(clientId)
      .first<{ organization_id: string }>();
    expect(clientOrganization?.organization_id).toBe("default-authforest");

    const policyRedirectUri = "http://localhost:5174/api/auth/callback/authforest";
    const policyAuthorizationUrl = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      state: "policy-test",
      scope: "openid profile email",
      redirect_uri: policyRedirectUri,
      nonce: "policy-nonce",
      code_challenge_method: "S256",
      code_challenge: "c".repeat(43),
    });
    const policyAuthorizationPath = `/oauth2/authorize?${policyAuthorizationUrl}`;
    const unverifiedSignIn = formRequest(policyAuthorizationPath, {
      username,
      password,
      consent: "true",
    });
    unverifiedSignIn.headers.set("cf-connecting-ip", "198.51.100.42");
    unverifiedSignIn.headers.set("accept", "text/html");
    expect((await fetchWorker(unverifiedSignIn)).status).toBe(403);
    await env.DB.prepare("UPDATE users SET email_verified = 1 WHERE id = ?").bind(userId).run();
    const verifiedSignIn = formRequest(policyAuthorizationPath, {
      username,
      password,
      consent: "true",
    });
    verifiedSignIn.headers.set("cf-connecting-ip", "203.0.113.42");
    verifiedSignIn.headers.set("accept", "text/html");
    const verifiedAuthorization = await fetchWorker(verifiedSignIn);
    expect(verifiedAuthorization.status).toBe(303);
    expect(verifiedAuthorization.headers.get("location")).toContain(policyRedirectUri);
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET email_verified = 0 WHERE id = ?").bind(userId),
      env.DB.prepare(
        `UPDATE organization_auth_policies
         SET password_allowed = 1, passkey_allowed = 1, require_verified_email = 0
         WHERE organization_id = 'default-authforest'`,
      ),
    ]);

    const wrongDeleteRequest = formRequest(`/admin/clients/${encodeURIComponent(clientId)}?/delete`, {
      clientId,
      confirmation: clientId,
    });
    wrongDeleteRequest.headers.set("cookie", cookie);
    wrongDeleteRequest.headers.set("accept", "text/html");
    expect((await fetchWorker(wrongDeleteRequest)).status, "reject unconfirmed delete").toBe(400);

    const deleteRequest = formRequest(`/admin/clients/${encodeURIComponent(clientId)}?/delete`, {
      clientId,
      confirmation: `DELETE ${clientId}`,
    });
    deleteRequest.headers.set("cookie", cookie);
    deleteRequest.headers.set("accept", "text/html");
    expect((await fetchWorker(deleteRequest)).status, "delete client").toBe(303);
    const removed = await env.DB.prepare("SELECT client_id FROM oauth_clients WHERE client_id = ?")
      .bind(clientId)
      .first();
    expect(removed).toBeNull();
    const removedOrganization = await env.DB.prepare(
      "SELECT client_id FROM organization_clients WHERE client_id = ?",
    )
      .bind(clientId)
      .first();
    expect(removedOrganization).toBeNull();
    const generatedRequest = formRequest("/admin/clients/new?/create", {
      clientId: suggestedId,
      clientName: "Generated ID client",
      clientType: "public",
      redirectUris: "http://localhost:5174/api/auth/callback/authforest",
      logoutUris: "",
      scopes: "openid",
      passkey: "on",
    });
    generatedRequest.headers.set("cookie", cookie);
    generatedRequest.headers.set("accept", "text/html");
    expect((await fetchWorker(generatedRequest)).status).toBe(303);
    expect(
      await env.DB.prepare("SELECT client_id FROM oauth_clients WHERE client_id = ?")
        .bind(suggestedId)
        .first(),
    ).not.toBeNull();
    const invalidRequest = formRequest("/admin/clients/new?/create", {
      clientId: `custom-${suffix}`,
      clientName: "Preserved name",
      clientType: "confidential",
      publicKey: '{"kty":"EC","crv":"P-256","d":"private-test-value"}',
      redirectUris: "https://app.example.test/callback",
      logoutUris: "",
      scopes: "openid",
      passkey: "on",
    });
    invalidRequest.headers.set("cookie", cookie);
    invalidRequest.headers.set("accept", "text/html");
    const invalidResponse = await fetchWorker(invalidRequest);
    expect(invalidResponse.status).toBe(400);
    const invalidHtml = await invalidResponse.text();
    expect(invalidHtml).toContain(`custom-${suffix}`);
    expect(invalidHtml).toContain("Preserved name");
    expect(invalidHtml).not.toContain("private-test-value");

    const adminAction = (action: string, fields: Record<string, string>) => {
      const request = formRequest(`/admin/users?/${action}`, fields);
      request.headers.set("cookie", cookie);
      request.headers.set("accept", "text/html");
      return fetchWorker(request);
    };
    const newUsername = `new-${suffix}`;
    const createdUser = await adminAction("create", {
      username: newUsername,
      email: `${newUsername}@example.test`,
      firstName: "Test",
      lastName: "User",
    });
    expect(createdUser.status, "create passkey-first user").toBe(200);
    const enrollmentToken = (await createdUser.text()).match(/#token=([A-Za-z0-9_-]{43})/)?.[1];
    if (!enrollmentToken) throw new Error("Missing enrollment token");
    const newUser = await env.DB.prepare("SELECT id, password_hash FROM users WHERE username = ?")
      .bind(newUsername)
      .first<{ id: string; password_hash: string }>();
    expect(newUser?.password_hash).toBe("!passkey-only");
    if (!newUser) throw new Error("User creation did not persist");
    const newUserMembership = await env.DB.prepare(
      `SELECT organization_memberships.organization_id, organization_roles.name AS role_name
       FROM organization_memberships
       JOIN organization_membership_roles
         ON organization_membership_roles.membership_id = organization_memberships.id
        AND organization_membership_roles.organization_id = organization_memberships.organization_id
       JOIN organization_roles
         ON organization_roles.id = organization_membership_roles.role_id
        AND organization_roles.organization_id = organization_membership_roles.organization_id
       WHERE organization_memberships.user_id = ?`,
    )
      .bind(newUser.id)
      .first<{ organization_id: string; role_name: string }>();
    expect(newUserMembership).toMatchObject({
      organization_id: "default-authforest",
      role_name: "user",
    });
    const enrollment = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM passkey_enrollments WHERE user_id = ? AND expires_at > ?",
    )
      .bind(newUser.id, Date.now())
      .first<{ count: number }>();
    expect(enrollment?.count).toBe(1);
    const started = await fetchWorker(
      formRequest("/passkeys/enroll?/start", { token: enrollmentToken }),
    );
    expect(started.status).toBe(200);
    const enrollmentCookie = started.headers.get("set-cookie")?.split(";", 1)[0];
    expect(enrollmentCookie).toContain("af_passkey_enroll=");
    if (!enrollmentCookie) throw new Error("Missing enrollment session");
    const replay = await fetchWorker(
      formRequest("/passkeys/enroll?/start", { token: enrollmentToken }),
    );
    expect(replay.status).toBe(400);

    const registrationRequest = formRequest("/passkeys/enroll?/options", {});
    registrationRequest.headers.set("cookie", enrollmentCookie);
    registrationRequest.headers.set("accept", "application/json");
    const registrationOptions = await fetchWorker(registrationRequest);
    const registrationCookie = registrationOptions.headers.get("set-cookie")?.split(";", 1)[0];
    if (!registrationCookie) throw new Error("Missing registration challenge session");
    const registrationChallenge = await actionOptions(registrationOptions);
    const keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
      "sign",
      "verify",
    ]);
    const rawPublicKey = new Uint8Array(await crypto.subtle.exportKey("raw", keys.publicKey));
    const credentialId = crypto.getRandomValues(new Uint8Array(32));
    const credentialIdText = encodePasskeyBytes(credentialId);
    const rpIdHash = new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode("identity.example.test")),
    );
    const clientData = (type: string, challenge: string) =>
      new TextEncoder().encode(
        JSON.stringify({
          type,
          challenge,
          origin: issuer,
          crossOrigin: false,
        }),
      );
    const registrationData = clientData("webauthn.create", registrationChallenge);
    const coseKey = isoCBOR.encode(
      new Map<number, number | Uint8Array>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, rawPublicKey.slice(1, 33)],
        [-3, rawPublicKey.slice(33)],
      ]),
    );
    const authData = isoUint8Array.concat([
      rpIdHash,
      new Uint8Array([0x45, 0, 0, 0, 0]),
      new Uint8Array(16),
      new Uint8Array([0, credentialId.length]),
      credentialId,
      coseKey,
    ]);
    const attestation = isoCBOR.encode(
      new Map<string, string | Map<string, string> | Uint8Array>([
        ["fmt", "none"],
        ["attStmt", new Map()],
        ["authData", authData],
      ]),
    );
    const credential = JSON.stringify({
      id: credentialIdText,
      rawId: credentialIdText,
      type: "public-key",
      clientExtensionResults: {},
      response: {
        clientDataJSON: encodePasskeyBytes(registrationData),
        attestationObject: encodePasskeyBytes(attestation),
        transports: ["internal"],
      },
    });
    const verifyRegistration = formRequest("/passkeys/enroll?/verify", { credential });
    verifyRegistration.headers.set("cookie", `${enrollmentCookie}; ${registrationCookie}`);
    expect((await fetchWorker(verifyRegistration)).status, "register passkey").toBe(200);
    expect(
      await env.DB.prepare("SELECT id FROM passkeys WHERE id = ? AND user_id = ?")
        .bind(credentialIdText, newUser.id)
        .first(),
    ).not.toBeNull();
    const registrationReplay = formRequest("/passkeys/enroll?/verify", { credential });
    registrationReplay.headers.set("cookie", `${enrollmentCookie}; ${registrationCookie}`);
    expect((await fetchWorker(registrationReplay)).status).toBe(400);
    const adminRole = await env.DB.prepare(
      "SELECT id FROM organization_roles WHERE organization_id = 'default-authforest' AND name = 'admin'",
    ).first<{ id: string }>();
    if (!adminRole) throw new Error("Administrator role missing");
    expect((await adminAction("removeRole", { userId, roleId: adminRole.id })).status).toBe(400);
    expect(
      (await adminAction("assignRole", { userId: newUser.id, roleId: adminRole.id })).status,
    ).toBe(200);
    expect(
      (
        await adminAction("deletePasskey", {
          passkeyId: credentialIdText,
          confirmation: "REMOVE",
        })
      ).status,
    ).toBe(400);
    const otherPasskey = `other-${suffix}`;
    await env.DB.prepare(
      `INSERT INTO passkeys (id, user_id, public_key, counter, device_type, backed_up, created_at)
       VALUES (?, ?, ?, 0, 'singleDevice', 0, ?)`,
    )
      .bind(otherPasskey, userId, "unused", new Date().toISOString())
      .run();
    expect(
      (
        await adminAction("deletePasskey", {
          passkeyId: otherPasskey,
          confirmation: "REMOVE",
        })
      ).status,
    ).toBe(200);
    expect(
      await env.DB.prepare("SELECT id FROM passkeys WHERE id = ?").bind(credentialIdText).first(),
    ).not.toBeNull();
    const loginOptionsRequest = formRequest("/admin/login?/passkeyOptions", {});
    loginOptionsRequest.headers.set("accept", "application/json");
    const loginOptions = await fetchWorker(loginOptionsRequest);
    const loginCookie = loginOptions.headers.get("set-cookie")?.split(";", 1)[0];
    if (!loginCookie) throw new Error("Missing passkey login session");
    const loginChallenge = await actionOptions(loginOptions);
    const loginData = clientData("webauthn.get", loginChallenge);
    const loginAuthData = isoUint8Array.concat([rpIdHash, new Uint8Array([0x05, 0, 0, 0, 1])]);
    const clientDataHash = new Uint8Array(await crypto.subtle.digest("SHA-256", loginData));
    const privateKey = createPrivateKey({
      key: Buffer.from(await crypto.subtle.exportKey("pkcs8", keys.privateKey)),
      format: "der",
      type: "pkcs8",
    });
    const signature = sign(
      "sha256",
      isoUint8Array.concat([loginAuthData, clientDataHash]),
      privateKey,
    );
    const assertion = JSON.stringify({
      id: credentialIdText,
      rawId: credentialIdText,
      type: "public-key",
      clientExtensionResults: {},
      response: {
        clientDataJSON: encodePasskeyBytes(loginData),
        authenticatorData: encodePasskeyBytes(loginAuthData),
        signature: encodePasskeyBytes(signature),
      },
    });
    const passkeyLogin = formRequest("/admin/login?/passkeyVerify", { credential: assertion });
    passkeyLogin.headers.set("cookie", loginCookie);
    passkeyLogin.headers.set("accept", "text/html");
    const passkeyLoginResult = await fetchWorker(passkeyLogin);
    expect(passkeyLoginResult.status, "passkey admin login").toBe(303);
    expect(passkeyLoginResult.headers.get("location")).toBe("/admin/overview");

    const passkeyClientId = `passkey-client-${suffix}`;
    const redirectUri = "https://clicure.example.test/callback";
    const clientKeys = await generateKeyPair("ES256", { extractable: true });
    await env.DB.prepare(
      `INSERT INTO oauth_clients (
        id, client_id, client_name, client_type, redirect_uris_json, scopes, grant_types,
        passkey_login_enabled, client_public_jwk
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
    )
      .bind(
        `passkey-${suffix}`,
        passkeyClientId,
        "Passkey test",
        "confidential",
        JSON.stringify([redirectUri]),
        "openid offline_access",
        "authorization_code refresh_token",
        JSON.stringify(await exportJWK(clientKeys.publicKey)),
      )
      .run();
    await env.DB.prepare(
      "INSERT INTO organization_clients (client_id, organization_id) VALUES (?, 'default-authforest')",
    )
      .bind(passkeyClientId)
      .run();
    const oauthParams = new URLSearchParams({
      client_id: passkeyClientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid offline_access",
      code_challenge_method: "S256",
      code_challenge: await createCodeChallenge("v".repeat(43)),
    });
    const oauthPath = `/oauth2/authorize?${oauthParams}`;
    const oauthOptionsRequest = formRequest(oauthPath, { _action: "passkeyOptions" });
    oauthOptionsRequest.headers.set("accept", "application/json");
    const oauthOptions = await fetchWorker(oauthOptionsRequest);
    const oauthCookie = oauthOptions.headers.get("set-cookie")?.split(";", 1)[0];
    if (!oauthCookie) throw new Error("Missing OAuth passkey session");
    const oauthChallenge = await actionOptions(oauthOptions);
    const oauthData = clientData("webauthn.get", oauthChallenge);
    const oauthAuthData = isoUint8Array.concat([rpIdHash, new Uint8Array([0x05, 0, 0, 0, 2])]);
    const oauthDataHash = new Uint8Array(await crypto.subtle.digest("SHA-256", oauthData));
    const oauthAssertion = JSON.stringify({
      id: credentialIdText,
      rawId: credentialIdText,
      type: "public-key",
      clientExtensionResults: {},
      response: {
        clientDataJSON: encodePasskeyBytes(oauthData),
        authenticatorData: encodePasskeyBytes(oauthAuthData),
        signature: encodePasskeyBytes(
          sign("sha256", isoUint8Array.concat([oauthAuthData, oauthDataHash]), privateKey),
        ),
      },
    });
    const oauthVerify = (consent: string) => {
      const request = formRequest(oauthPath, {
        _action: "passkeyVerify",
        credential: oauthAssertion,
        consent,
      });
      request.headers.set("cookie", oauthCookie);
      request.headers.set("accept", "text/html");
      return fetchWorker(request);
    };
    expect((await oauthVerify("false")).status).toBe(400);
    const authorized = await oauthVerify("true");
    expect(authorized.status, "passkey OAuth authorization").toBe(303);
    const redirect = new URL(authorized.headers.get("location") ?? "");
    expect(redirect.origin).toBe(new URL(redirectUri).origin);
    const code = redirect.searchParams.get("code");
    if (!code) throw new Error("Missing authorization code");
    expect((await oauthVerify("true")).status).toBe(400);
    const clientAssertion = () =>
      new SignJWT()
        .setProtectedHeader({ alg: "ES256" })
        .setIssuer(passkeyClientId)
        .setSubject(passkeyClientId)
        .setAudience(`${issuer}/oauth2/token`)
        .setIssuedAt()
        .setExpirationTime("2m")
        .setJti(crypto.randomUUID())
        .sign(clientKeys.privateKey);
    const clientFields = async () => ({
      client_id: passkeyClientId,
      client_assertion_type: "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
      client_assertion: await clientAssertion(),
    });
    const exchange = await fetchWorker(
      formRequest("/oauth2/token", {
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        code_verifier: "v".repeat(43),
        ...(await clientFields()),
      }),
    );
    expect(exchange.status, "private-key code exchange").toBe(200);
    const tokens = v.parse(tokenResponseSchema, await exchange.json());
    if (!tokens.refresh_token) throw new Error("Missing refresh token");
    const refresh = await fetchWorker(
      formRequest("/oauth2/token", {
        grant_type: "refresh_token",
        refresh_token: tokens.refresh_token,
        ...(await clientFields()),
      }),
    );
    expect(refresh.status, "private-key token refresh").toBe(200);
    const refreshedTokens = v.parse(tokenResponseSchema, await refresh.json());
    if (!refreshedTokens.refresh_token) throw new Error("Missing rotated refresh token");
    expect(
      (await adminAction("delete", { userId: newUser.id, confirmation: newUsername })).status,
    ).toBe(400);
    expect(
      (await adminAction("removeRole", { userId: newUser.id, roleId: adminRole.id })).status,
    ).toBe(200);
    expect(
      (await adminAction("delete", { userId: newUser.id, confirmation: newUsername })).status,
    ).toBe(200);
    expect(
      await env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(newUser.id).first(),
    ).not.toBeNull();
    expect(
      await env.DB.prepare(
        "SELECT id FROM organization_memberships WHERE user_id = ? AND organization_id = 'default-authforest'",
      )
        .bind(newUser.id)
        .first(),
    ).toBeNull();
    const revokedRefresh = await fetchWorker(
      formRequest("/oauth2/token", {
        grant_type: "refresh_token",
        refresh_token: refreshedTokens.refresh_token,
        ...(await clientFields()),
      }),
    );
    await expect(revokedRefresh.json()).resolves.toMatchObject({ error: "invalid_grant" });
  });

  it("authenticates private-key clients and rejects replay, invalid audience, and secret fallback", async () => {
    const suffix = crypto.randomUUID();
    const clientId = `assertion-client-${suffix}`;
    const key = await generateKeyPair("ES256", { extractable: true });
    const publicJwk = await exportJWK(key.publicKey);
    await env.DB.prepare(
      `INSERT INTO oauth_clients (id, client_id, client_name, client_type, client_public_jwk)
       VALUES (?, ?, ?, ?, ?)`,
    )
      .bind(suffix, clientId, "Assertion test", "confidential", JSON.stringify(publicJwk))
      .run();
    await env.DB.prepare(
      "INSERT INTO organization_clients (client_id, organization_id) VALUES (?, 'default-authforest')",
    )
      .bind(clientId)
      .run();

    const makeAssertion = (audience: string) =>
      new SignJWT()
        .setProtectedHeader({ alg: "ES256" })
        .setIssuer(clientId)
        .setSubject(clientId)
        .setAudience(audience)
        .setIssuedAt()
        .setExpirationTime("2m")
        .setJti(crypto.randomUUID())
        .sign(key.privateKey);
    const request = (assertion: string, extra: Record<string, string> = {}) =>
      formRequest("/oauth2/token", {
        grant_type: "authorization_code",
        code: "missing-code",
        redirect_uri: "https://clicure.example.test/callback",
        code_verifier: "v".repeat(43),
        client_id: clientId,
        client_assertion_type: "urn:ietf:params:oauth:client-assertion-type:jwt-bearer",
        client_assertion: assertion,
        ...extra,
      });

    const assertion = await makeAssertion(`${issuer}/oauth2/token`);
    const accepted = await fetchWorker(request(assertion));
    await expect(accepted.json()).resolves.toMatchObject({ error: "invalid_grant" });
    const replay = await fetchWorker(request(assertion));
    await expect(replay.json()).resolves.toMatchObject({ error: "invalid_client" });
    const wrongAudience = await fetchWorker(
      request(await makeAssertion(`${issuer}/oauth2/revoke`)),
    );
    await expect(wrongAudience.json()).resolves.toMatchObject({ error: "invalid_client" });
    const mixed = await fetchWorker(
      request(await makeAssertion(`${issuer}/oauth2/token`), { client_secret: "wrong" }),
    );
    await expect(mixed.json()).resolves.toMatchObject({ error: "invalid_client" });
    const wrongKey = await generateKeyPair("ES256");
    const now = Math.floor(Date.now() / 1000);
    for (const [claimIssuer, subject, issuedAt, expiresAt, signingKey] of [
      ["wrong-issuer", clientId, now, now + 60, key.privateKey],
      [clientId, "wrong-subject", now, now + 60, key.privateKey],
      [clientId, clientId, now - 60, now - 1, key.privateKey],
      [clientId, clientId, now, now + 60, wrongKey.privateKey],
    ] as const) {
      const invalid = await new SignJWT()
        .setProtectedHeader({ alg: "ES256" })
        .setIssuer(claimIssuer)
        .setSubject(subject)
        .setAudience(`${issuer}/oauth2/token`)
        .setIssuedAt(issuedAt)
        .setExpirationTime(expiresAt)
        .setJti(crypto.randomUUID())
        .sign(signingKey);
      await expect((await fetchWorker(request(invalid))).json()).resolves.toMatchObject({
        error: "invalid_client",
      });
    }
    const concurrent = await makeAssertion(`${issuer}/oauth2/token`);
    const responses = await Promise.all([
      fetchWorker(request(concurrent)),
      fetchWorker(request(concurrent)),
    ]);
    const outcomes = await Promise.all(
      responses.map(
        async (response) => v.parse(v.object({ error: v.string() }), await response.json()).error,
      ),
    );
    expect(outcomes.sort()).toEqual(["invalid_client", "invalid_grant"]);
  });

  it("exchanges PKCE codes, serves claims, rotates and revokes tokens, and validates logout redirects", async () => {
    const suffix = crypto.randomUUID().replaceAll("-", "");
    const clientId = `worker-oidc-${suffix}`;
    const clientSecret = `worker-secret-${suffix}`;
    const clientSecretHash = await hashPassword(clientSecret);
    const userId = `worker-user-${suffix}`;
    const username = `worker-${suffix}`;
    const email = `${username}@example.test`;
    const redirectUri = "https://clicure.example.test/api/auth/callback/authforest";
    const postLogoutRedirectUri = "https://clicure.example.test/login";
    const scope = "openid profile email offline_access";
    const verifier = "v".repeat(43);
    const challenge = await createCodeChallenge(verifier);
    const code = `worker-code-${suffix}`;
    const nonce = `worker-nonce-${suffix}`;
    const now = new Date();

    await env.DB.prepare(
      `INSERT INTO users (id, username, email, password_hash, email_verified, first_name, last_name)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(userId, username, email, "unused-worker-test-hash", 0, "Ada", "Lovelace")
      .run();
    const membershipId = `worker-membership-${suffix}`;
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO organization_memberships
         (id, organization_id, user_id, created_by, joined_at)
         VALUES (?, 'default-authforest', ?, 'worker-test', datetime('now'))`,
      ).bind(membershipId, userId),
      env.DB.prepare(
        `INSERT INTO organization_membership_roles (organization_id, membership_id, role_id)
         SELECT 'default-authforest', ?, id FROM organization_roles
         WHERE organization_id = 'default-authforest' AND name = 'user'`,
      ).bind(membershipId),
    ]);

    await env.DB.prepare(
      `INSERT INTO oauth_clients (
         id, client_id, client_secret_hash, client_name, client_type, redirect_uris_json,
         post_logout_redirect_uris_json, scopes, grant_types
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        `record-${suffix}`,
        clientId,
        clientSecretHash,
        "Worker OIDC contract client",
        "confidential",
        JSON.stringify([redirectUri]),
        JSON.stringify([postLogoutRedirectUri]),
        scope,
        "authorization_code refresh_token",
      )
      .run();
    await env.DB.prepare(
      "INSERT INTO organization_clients (client_id, organization_id) VALUES (?, 'default-authforest')",
    )
      .bind(clientId)
      .run();

    await env.DB.prepare(
      `INSERT INTO authorization_codes (
         code_hash, client_id, user_id, username, redirect_uri, scope, nonce,
         code_challenge, code_challenge_method, issued_at, expires_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        await hashOpaqueToken(code),
        clientId,
        userId,
        username,
        redirectUri,
        scope,
        nonce,
        challenge,
        "S256",
        now.toISOString(),
        new Date(now.getTime() + 5 * 60_000).toISOString(),
      )
      .run();

    const invalidVerifierResponse = await fetchWorker(
      formRequest("/oauth2/token", {
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        code_verifier: `${verifier}x`,
        client_id: clientId,
        client_secret: clientSecret,
      }),
    );
    expect(invalidVerifierResponse.status).toBe(400);
    await expect(invalidVerifierResponse.json()).resolves.toMatchObject({
      error: "invalid_grant",
    });

    const tokenResponse = await fetchWorker(
      formRequest("/oauth2/token", {
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        code_verifier: verifier,
        client_id: clientId,
        client_secret: clientSecret,
      }),
    );
    expect(tokenResponse.status).toBe(200);
    expect(tokenResponse.headers.get("cache-control")).toBe("no-store");
    const tokens = v.parse(tokenResponseSchema, await tokenResponse.json());
    expect(tokens.scope).toBe(scope);
    expect(tokens.refresh_token).toBeDefined();

    const jwksResponse = await fetchWorker(new Request(`${issuer}/.well-known/jwks.json`));
    expect(jwksResponse.status).toBe(200);
    const jwks = (await jwksResponse.json()) as JSONWebKeySet;
    const { payload: idTokenClaims } = await jwtVerify(tokens.id_token, createLocalJWKSet(jwks), {
      issuer,
      audience: clientId,
      algorithms: ["RS256"],
    });
    expect(idTokenClaims).toMatchObject({
      sub: userId,
      org_id: "default-authforest",
      nonce,
      email,
      email_verified: false,
      given_name: "Ada",
      family_name: "Lovelace",
      org_roles: ["user"],
      token_use: "id",
    });

    const userInfoResponse = await fetchWorker(
      new Request(`${issuer}/oauth2/userinfo`, {
        headers: { authorization: `Bearer ${tokens.access_token}` },
      }),
    );
    expect(userInfoResponse.status).toBe(200);
    await expect(userInfoResponse.json()).resolves.toMatchObject({
      sub: userId,
      org_id: "default-authforest",
      name: "Ada Lovelace",
      email,
      email_verified: false,
    });

    const codeReplayResponse = await fetchWorker(
      formRequest("/oauth2/token", {
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        code_verifier: verifier,
        client_id: clientId,
        client_secret: clientSecret,
      }),
    );
    expect(codeReplayResponse.status).toBe(400);

    if (!tokens.refresh_token) {
      throw new Error("Authorization-code exchange did not return a refresh token");
    }
    const refreshResponse = await fetchWorker(
      formRequest("/oauth2/token", {
        grant_type: "refresh_token",
        refresh_token: tokens.refresh_token,
        client_id: clientId,
        client_secret: clientSecret,
      }),
    );
    expect(refreshResponse.status).toBe(200);
    const rotatedTokens = v.parse(tokenResponseSchema, await refreshResponse.json());
    expect(rotatedTokens.refresh_token).toBeDefined();

    const refreshReplayResponse = await fetchWorker(
      formRequest("/oauth2/token", {
        grant_type: "refresh_token",
        refresh_token: tokens.refresh_token,
        client_id: clientId,
        client_secret: clientSecret,
      }),
    );
    expect(refreshReplayResponse.status).toBe(400);
    await expect(refreshReplayResponse.json()).resolves.toMatchObject({
      error: "invalid_grant",
    });

    if (!rotatedTokens.refresh_token) {
      throw new Error("Refresh rotation did not return a replacement token");
    }
    const familyRevokedResponse = await fetchWorker(
      formRequest("/oauth2/token", {
        grant_type: "refresh_token",
        refresh_token: rotatedTokens.refresh_token,
        client_id: clientId,
        client_secret: clientSecret,
      }),
    );
    expect(familyRevokedResponse.status).toBe(400);

    const revocationResponse = await fetchWorker(
      formRequest("/oauth2/revoke", {
        token: tokens.access_token,
        token_type_hint: "access_token",
        client_id: clientId,
        client_secret: clientSecret,
      }),
    );
    expect(revocationResponse.status).toBe(200);
    expect(await revocationResponse.text()).toBe("");

    const revokedUserInfoResponse = await fetchWorker(
      new Request(`${issuer}/oauth2/userinfo`, {
        headers: { authorization: `Bearer ${tokens.access_token}` },
      }),
    );
    expect(revokedUserInfoResponse.status).toBe(401);

    const invalidLogoutResponse = await fetchWorker(
      new Request(
        `${issuer}/oauth2/logout?${new URLSearchParams({
          id_token_hint: tokens.id_token,
          client_id: clientId,
          post_logout_redirect_uri: "https://attacker.example.test/",
        })}`,
      ),
    );
    expect(invalidLogoutResponse.status).toBe(400);

    const logoutResponse = await fetchWorker(
      new Request(
        `${issuer}/oauth2/logout?${new URLSearchParams({
          id_token_hint: tokens.id_token,
          client_id: clientId,
          post_logout_redirect_uri: postLogoutRedirectUri,
          state: "worker-logout-state",
        })}`,
        { redirect: "manual" },
      ),
    );
    expect(logoutResponse.status).toBe(303);
    expect(logoutResponse.headers.get("location")).toBe(
      `${postLogoutRedirectUri}?state=worker-logout-state`,
    );
  });
});
