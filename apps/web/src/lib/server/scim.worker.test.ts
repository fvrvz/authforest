/// <reference types="@cloudflare/vitest-plugin/types" />

import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import { withFrameworkRequest } from "void/_env";
import { hashOpaqueToken } from "#server/crypto";

const issuer = "https://identity.example.test";

function fetchWorker(request: Request): Promise<Response> {
  return withFrameworkRequest(env, () => exports.default.fetch(request));
}

describe("Inbound SCIM 2.0 contract", () => {
  it("enforces bearer auth, provisions Users & Groups, isolates tenants, and rejects revoked tokens", async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const orgA = crypto.randomUUID();
    const orgB = crypto.randomUUID();
    const tokenA = `afscim_test_a_${suffix}`;
    const tokenB = `afscim_test_b_${suffix}`;
    const tokenAId = crypto.randomUUID();
    const tokenBId = crypto.randomUUID();
    const roleA = crypto.randomUUID();

    await env.DB.batch([
      env.DB.prepare("INSERT INTO organizations (id, slug, name) VALUES (?, ?, ?)").bind(
        orgA,
        `scim-a-${suffix}`,
        "SCIM Org A",
      ),
      env.DB.prepare("INSERT INTO organizations (id, slug, name) VALUES (?, ?, ?)").bind(
        orgB,
        `scim-b-${suffix}`,
        "SCIM Org B",
      ),
      env.DB.prepare(
        "INSERT INTO organization_roles (id, organization_id, name, description, is_system) VALUES (?, ?, 'user', 'User', 1)",
      ).bind(roleA, orgA),
      env.DB.prepare(
        "INSERT INTO organization_scim_tokens (id, organization_id, name, token_hash, prefix) VALUES (?, ?, 'Tok A', ?, 'afscim_test_a')",
      ).bind(tokenAId, orgA, await hashOpaqueToken(tokenA)),
      env.DB.prepare(
        "INSERT INTO organization_scim_tokens (id, organization_id, name, token_hash, prefix) VALUES (?, ?, 'Tok B', ?, 'afscim_test_b')",
      ).bind(tokenBId, orgB, await hashOpaqueToken(tokenB)),
    ]);

    let createdUserId = "";
    try {
      // Unauthenticated request rejected (401)
      const unauth = await fetchWorker(new Request(`${issuer}/scim/v2/Users`));
      expect(unauth.status).toBe(401);

      // Provision user in Org A
      const createRes = await fetchWorker(
        new Request(`${issuer}/scim/v2/Users`, {
          method: "POST",
          headers: {
            authorization: `Bearer ${tokenA}`,
            "content-type": "application/scim+json",
          },
          body: JSON.stringify({
            userName: `scim-user-${suffix}`,
            emails: [{ value: `scim-${suffix}@example.test`, primary: true }],
            name: { givenName: "Ada", familyName: "Lovelace" },
          }),
        }),
      );
      expect(createRes.status).toBe(201);
      const createdUser = (await createRes.json()) as { id: string; userName: string };
      createdUserId = createdUser.id;
      expect(createdUser.userName).toBe(`scim-user-${suffix}`);

      // Org A sees user; Org B does NOT
      const getA = await fetchWorker(
        new Request(`${issuer}/scim/v2/Users/${createdUserId}`, {
          headers: { authorization: `Bearer ${tokenA}` },
        }),
      );
      expect(getA.status).toBe(200);

      const getB = await fetchWorker(
        new Request(`${issuer}/scim/v2/Users/${createdUserId}`, {
          headers: { authorization: `Bearer ${tokenB}` },
        }),
      );
      expect(getB.status).toBe(404);

      // Create group in Org A + duplicate 409
      const groupRes = await fetchWorker(
        new Request(`${issuer}/scim/v2/Groups`, {
          method: "POST",
          headers: {
            authorization: `Bearer ${tokenA}`,
            "content-type": "application/scim+json",
          },
          body: JSON.stringify({ displayName: `ScimTeam-${suffix}` }),
        }),
      );
      expect(groupRes.status).toBe(201);

      const dupGroup = await fetchWorker(
        new Request(`${issuer}/scim/v2/Groups`, {
          method: "POST",
          headers: {
            authorization: `Bearer ${tokenA}`,
            "content-type": "application/scim+json",
          },
          body: JSON.stringify({ displayName: `ScimTeam-${suffix}` }),
        }),
      );
      expect(dupGroup.status).toBe(409);

      // Delete user in Org A (204)
      const delRes = await fetchWorker(
        new Request(`${issuer}/scim/v2/Users/${createdUserId}`, {
          method: "DELETE",
          headers: { authorization: `Bearer ${tokenA}`, origin: issuer },
        }),
      );
      expect(delRes.status).toBe(204);

      // Revoked token rejected (401)
      await env.DB.prepare(
        "UPDATE organization_scim_tokens SET revoked_at = datetime('now') WHERE id = ?",
      )
        .bind(tokenAId)
        .run();
      const revokedRes = await fetchWorker(
        new Request(`${issuer}/scim/v2/Users`, {
          headers: { authorization: `Bearer ${tokenA}` },
        }),
      );
      expect(revokedRes.status).toBe(401);
    } finally {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM organizations WHERE id IN (?, ?)").bind(orgA, orgB),
        ...(createdUserId
          ? [env.DB.prepare("DELETE FROM users WHERE id = ?").bind(createdUserId)]
          : []),
      ]);
    }
  });
});
