/// <reference types="@cloudflare/vitest-plugin/types" />

import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import { withFrameworkRequest } from "void/_env";
import { hashOpaqueToken, hashPassword, verifyPassword } from "#server/crypto";

const issuer = "https://identity.example.test";

function fetchWorker(request: Request): Promise<Response> {
  return withFrameworkRequest(env, () => exports.default.fetch(request));
}

function jsonPost(path: string, body: unknown): Request {
  return new Request(`${issuer}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: issuer },
    body: JSON.stringify(body),
  });
}

describe("password reset flow (issue #31)", () => {
  it("stays enumeration-safe, resets password once, revokes active sessions, and rejects reused/expired tokens", async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const userId = crypto.randomUUID();
    const email = `reset-${suffix}@example.test`;
    const username = `reset-user-${suffix}`;
    const oldPassword = "OldPassword123!";
    const newPassword = "NewSecurePassword456!";
    const validToken = `valid-reset-${suffix}`;
    const expiredToken = `expired-reset-${suffix}`;
    const sessionHash = await hashOpaqueToken(`ui-sess-${suffix}`);
    const rtHash = await hashOpaqueToken(`rt-${suffix}`);

    const nowMs = Date.now();
    await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO users (id, username, email, password_hash) VALUES (?, ?, ?, ?)",
      ).bind(userId, username, email, await hashPassword(oldPassword)),
      env.DB.prepare(
        "INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, used) VALUES (?, ?, ?, ?, 0)",
      ).bind(
        crypto.randomUUID(),
        userId,
        await hashOpaqueToken(validToken),
        new Date(nowMs + 30 * 60_000).toISOString(),
      ),
      env.DB.prepare(
        "INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, used) VALUES (?, ?, ?, ?, 0)",
      ).bind(
        crypto.randomUUID(),
        userId,
        await hashOpaqueToken(expiredToken),
        new Date(nowMs - 60_000).toISOString(),
      ),
      env.DB.prepare(
        "INSERT INTO ui_sessions (session_hash, user_id, username, issued_at, expires_at) VALUES (?, ?, ?, ?, ?)",
      ).bind(
        sessionHash,
        userId,
        username,
        new Date(nowMs).toISOString(),
        new Date(nowMs + 60 * 60_000).toISOString(),
      ),
      env.DB.prepare(
        "INSERT INTO refresh_tokens (jti, user_id, username, client_id, scope, access_token_id, issued_at, expires_at) VALUES (?, ?, ?, 'client-x', 'openid', '', ?, ?)",
      ).bind(
        rtHash,
        userId,
        username,
        new Date(nowMs).toISOString(),
        new Date(nowMs + 60 * 60_000).toISOString(),
      ),
    ]);

    try {
      // 1. Enumeration-safe identical responses
      const knownRes = await fetchWorker(
        jsonPost("/api/v1/users/request-password-reset", { email }),
      );
      const unknownRes = await fetchWorker(
        jsonPost("/api/v1/users/request-password-reset", { email: "nobody@example.test" }),
      );
      expect(knownRes.status).toBe(200);
      expect(unknownRes.status).toBe(200);
      expect(await knownRes.json()).toEqual(await unknownRes.json());

      // 2. Reset page renders cleanly with token query param
      const pageRes = await fetchWorker(
        new Request(`${issuer}/reset-password?token=${validToken}`),
      );
      expect(pageRes.status).toBe(200);
      expect(await pageRes.text()).toContain("Reset your password");

      // 3. Expired token is rejected
      const expiredRes = await fetchWorker(
        jsonPost("/api/v1/users/reset-password", { token: expiredToken, password: newPassword }),
      );
      expect(expiredRes.status).toBe(400);

      // 4. Valid token updates password and revokes active UI + refresh sessions
      const resetRes = await fetchWorker(
        jsonPost("/api/v1/users/reset-password", { token: validToken, password: newPassword }),
      );
      expect(resetRes.status).toBe(200);

      const userRow = await env.DB.prepare("SELECT password_hash FROM users WHERE id = ?")
        .bind(userId)
        .first<{ password_hash: string }>();
      expect(await verifyPassword(newPassword, userRow?.password_hash ?? "")).toBe(true);
      expect(await verifyPassword(oldPassword, userRow?.password_hash ?? "")).toBe(false);

      const uiRow = await env.DB.prepare("SELECT session_hash FROM ui_sessions WHERE session_hash = ?")
        .bind(sessionHash)
        .first();
      expect(uiRow).toBeNull();

      const rtRow = await env.DB.prepare("SELECT revoked_at FROM refresh_tokens WHERE jti = ?")
        .bind(rtHash)
        .first<{ revoked_at: string | null }>();
      expect(rtRow?.revoked_at).toBeTruthy();

      // 5. Reused token is rejected
      const reuseRes = await fetchWorker(
        jsonPost("/api/v1/users/reset-password", { token: validToken, password: "AnotherPassword789!" }),
      );
      expect(reuseRes.status).toBe(400);
    } finally {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM password_reset_tokens WHERE user_id = ?").bind(userId),
        env.DB.prepare("DELETE FROM refresh_tokens WHERE user_id = ?").bind(userId),
        env.DB.prepare("DELETE FROM ui_sessions WHERE user_id = ?").bind(userId),
        env.DB.prepare("DELETE FROM users WHERE id = ?").bind(userId),
      ]);
    }
  });
});
