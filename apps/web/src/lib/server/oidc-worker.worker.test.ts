/// <reference types="@cloudflare/vitest-plugin/types" />

import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import { withFrameworkRequest } from "void/_env";

function fetchWorker(request: Request): Promise<Response> {
  return withFrameworkRequest(env, () => exports.default.fetch(request));
}

describe("OIDC Worker integration", () => {
  it("serves discovery metadata from the built Worker", async () => {
    const response = await fetchWorker(
      new Request("https://identity.example.test/.well-known/openid-configuration"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      issuer: "https://identity.example.test",
      revocation_endpoint: "https://identity.example.test/oauth2/revoke",
      end_session_endpoint: "https://identity.example.test/oauth2/logout",
    });
  });

  it("applies the generated D1 schema migrations", async () => {
    const result = await env.DB.prepare("PRAGMA table_info(oauth_clients)").all<{
      name: string;
    }>();

    expect(result.results.some((column) => column.name === "post_logout_redirect_uris_json")).toBe(
      true,
    );
  });

  it("returns validity-neutral success when a client revokes an unknown token", async () => {
    await env.DB.prepare(
      "INSERT INTO oauth_clients (id, client_id, client_name, client_type) VALUES (?, ?, ?, ?)",
    )
      .bind("worker-client-record", "worker-client", "Worker test client", "public")
      .run();
    await env.DB.prepare(
      "INSERT INTO organization_clients (client_id, organization_id) VALUES ('worker-client', 'default-authforest')",
    ).run();

    const response = await fetchWorker(
      new Request("https://identity.example.test/oauth2/revoke", {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          origin: "https://identity.example.test",
        },
        body: "token=unknown-token&client_id=worker-client",
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toBe("");
  });

  it("shows a CSRF-bound confirmation page for logout requests without an ID-token hint", async () => {
    const response = await fetchWorker(new Request("https://identity.example.test/oauth2/logout"));

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(response.headers.get("content-security-policy")).toContain("form-action 'self'");
    expect(response.headers.get("set-cookie")).toContain("af_logout_confirmation=");
    expect(await response.text()).toContain("Confirm to end your AuthForest session.");
  });
});
