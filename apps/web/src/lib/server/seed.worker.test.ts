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
    await expect(
      verifyPassword(bootstrapPassword, firstAdmin?.password_hash ?? ""),
    ).resolves.toBe(true);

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
