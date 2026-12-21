/// <reference types="@cloudflare/vitest-plugin/types" />

import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import { withFrameworkRequest } from "void/_env";
import { signHs256Jwt, signRs256Jwt } from "#server/crypto";

const issuer = "https://identity.example.test";

function fetchWorker(request: Request): Promise<Response> {
  return withFrameworkRequest(env, () => exports.default.fetch(request));
}

async function createUser(username: string, email: string) {
  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO users (id, username, email, password_hash, email_verified, first_name, last_name)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, username, email, "unused-profile-test-hash", 1, "Initial", "Name")
    .run();
  return { id, username, email };
}

function profilePatch(username: string, token: string | undefined, payload: unknown): Request {
  const headers = new Headers({ "content-type": "application/json" });
  if (token) {
    headers.set("authorization", `Bearer ${token}`);
  }
  return new Request(`${issuer}/api/v1/users/${encodeURIComponent(username)}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify(payload),
  });
}

function selfProfilePatch(token: string | undefined, payload: unknown): Request {
  const headers = new Headers({ "content-type": "application/json" });
  if (token) {
    headers.set("authorization", `Bearer ${token}`);
  }
  return new Request(`${issuer}/api/v1/users/me`, {
    method: "PATCH",
    headers,
    body: JSON.stringify(payload),
  });
}

async function createAccessToken(userId: string): Promise<string> {
  return withFrameworkRequest(env, () => signHs256Jwt({ sub: userId }, 600, issuer));
}

async function createOidcAccessToken(userId: string, scope: string): Promise<string> {
  await env.DB.batch([
    env.DB.prepare(
      `INSERT OR IGNORE INTO oauth_clients (id, client_id, client_name, client_type)
       VALUES ('profile-client', 'clicure-local-dev', 'Profile test client', 'public')`,
    ),
    env.DB.prepare(
      `INSERT OR IGNORE INTO organization_clients (client_id, organization_id)
       VALUES ('clicure-local-dev', 'default-authforest')`,
    ),
    env.DB.prepare(
      `INSERT OR IGNORE INTO organization_memberships
       (id, organization_id, user_id, created_by)
       VALUES (?, 'default-authforest', ?, 'worker-test')`,
    ).bind(`profile-membership-${userId}`, userId),
  ]);
  return withFrameworkRequest(env, () =>
    signRs256Jwt(
      {
        sub: userId,
        client_id: "clicure-local-dev",
        org_id: "default-authforest",
        scope,
      },
      600,
      issuer,
      "clicure-local-dev",
      "access",
    ),
  );
}

describe("user profile Worker contract", () => {
  it("updates a user's own profile and marks a changed email unverified", async () => {
    const suffix = crypto.randomUUID().replaceAll("-", "");
    const username = `profile-${suffix}`;
    const initialEmail = `${username}@example.test`;
    const updatedEmail = `updated-${username}@example.test`;
    const takenEmail = `taken-${username}@example.test`;
    const user = await createUser(username, initialEmail);
    await createUser(`email-owner-${suffix}`, takenEmail);
    const token = await createAccessToken(user.id);

    const response = await fetchWorker(
      profilePatch(username, token, {
        email: updatedEmail,
        firstName: "Grace",
        lastName: "Hopper",
        DOB: "1906-12-09",
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toMatchObject({
      message: "User updated successfully",
      data: {
        id: user.id,
        username,
        createdBy: "system",
        email: updatedEmail,
        fullName: "Grace Hopper",
        firstName: "Grace",
        lastName: "Hopper",
        DOB: "1906-12-09",
        updatedBy: username,
        roles: [],
      },
    });

    const stored = await env.DB.prepare("SELECT email, email_verified FROM users WHERE id = ?")
      .bind(user.id)
      .first<{ email: string; email_verified: number }>();
    expect(stored?.email).toBe(updatedEmail);
    expect(stored?.email_verified).toBe(0);

    const conflict = await fetchWorker(profilePatch(username, token, { email: takenEmail }));
    expect(conflict.status).toBe(409);
  });

  it("requires authentication and prevents non-admin users from changing another profile", async () => {
    const suffix = crypto.randomUUID().replaceAll("-", "");
    const actor = await createUser(`actor-${suffix}`, `actor-${suffix}@example.test`);
    const target = await createUser(`target-${suffix}`, `target-${suffix}@example.test`);
    const token = await createAccessToken(actor.id);

    const unauthenticated = await fetchWorker(
      profilePatch(actor.username, undefined, {
        firstName: "Unauthenticated",
      }),
    );
    expect(unauthenticated.status).toBe(401);

    const forbidden = await fetchWorker(
      profilePatch(target.username, token, {
        firstName: "Not allowed",
      }),
    );
    expect(forbidden.status).toBe(403);

    const stored = await env.DB.prepare("SELECT first_name FROM users WHERE id = ?")
      .bind(target.id)
      .first<{ first_name: string }>();
    expect(stored?.first_name).toBe("Initial");
  });

  it("allows administrators to update another user's profile", async () => {
    const suffix = crypto.randomUUID().replaceAll("-", "");
    const admin = await createUser(`admin-${suffix}`, `admin-${suffix}@example.test`);
    const target = await createUser(`target-${suffix}`, `target-${suffix}@example.test`);

    await env.DB.prepare(
      "INSERT INTO roles (id, name, description) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
    )
      .bind(crypto.randomUUID(), "admin", "Administrator")
      .run();

    const role = await env.DB.prepare("SELECT id FROM roles WHERE name = ?")
      .bind("admin")
      .first<{ id: string }>();
    if (!role) {
      throw new Error("Admin role was not seeded");
    }
    await env.DB.prepare("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)")
      .bind(admin.id, role.id)
      .run();

    const token = await createAccessToken(admin.id);
    const response = await fetchWorker(
      profilePatch(target.username, token, {
        firstName: "Updated",
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      data: {
        username: target.username,
        firstName: "Updated",
        updatedBy: target.username,
      },
    });
  });

  it("updates the OIDC subject's own profile only with the profile:write scope", async () => {
    const suffix = crypto.randomUUID().replaceAll("-", "");
    const username = `oidc-profile-${suffix}`;
    const user = await createUser(username, `${username}@example.test`);
    const readOnlyToken = await createOidcAccessToken(user.id, "openid profile");

    const forbidden = await fetchWorker(
      selfProfilePatch(readOnlyToken, {
        firstName: "Not allowed",
      }),
    );
    expect(forbidden.status).toBe(403);

    const writeToken = await createOidcAccessToken(user.id, "openid profile profile:write");
    const response = await fetchWorker(
      selfProfilePatch(writeToken, {
        firstName: "Ada",
        lastName: "Lovelace",
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      data: { username, firstName: "Ada", lastName: "Lovelace" },
    });
  });
});
