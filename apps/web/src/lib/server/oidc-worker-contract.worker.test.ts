/// <reference types="@cloudflare/vitest-plugin/types" />

import * as v from "valibot";
import { createLocalJWKSet, jwtVerify, type JSONWebKeySet } from "jose";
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
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      origin: issuer,
    },
    body: new URLSearchParams(fields),
  });
}

async function createCodeChallenge(verifier: string): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
  );
  let binary = "";
  for (const byte of digest) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

describe("OIDC Worker contract", () => {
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
    const { payload: idTokenClaims } = await jwtVerify(
      tokens.id_token,
      createLocalJWKSet(jwks),
      { issuer, audience: clientId, algorithms: ["RS256"] },
    );
    expect(idTokenClaims).toMatchObject({
      sub: userId,
      nonce,
      email,
      email_verified: false,
      given_name: "Ada",
      family_name: "Lovelace",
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
