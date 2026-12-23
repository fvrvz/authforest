/// <reference types="@cloudflare/vitest-plugin/types" />

import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import { withFrameworkRequest } from "void/_env";

const issuer = "https://identity.example.test";

function fetchWorker(request: Request): Promise<Response> {
  return withFrameworkRequest(env, () => exports.default.fetch(request));
}

describe("production readiness endpoints", () => {
  it("serves /health with D1 liveness and no-store caching", async () => {
    const res = await fetchWorker(new Request(`${issuer}/health`));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    await expect(res.json()).resolves.toEqual({ status: "ok" });
  });

  it("advertises org claims and prompt values in OpenID Connect discovery", async () => {
    const res = await fetchWorker(
      new Request(`${issuer}/.well-known/openid-configuration`),
    );
    expect(res.status).toBe(200);
    const metadata = (await res.json()) as {
      prompt_values_supported?: string[];
      claims_supported?: string[];
    };
    expect(metadata.prompt_values_supported).toEqual(["none", "login"]);
    expect(metadata.claims_supported).toEqual(
      expect.arrayContaining([
        "org_id",
        "org_roles",
        "org_groups",
        "picture",
        "email_verified",
      ]),
    );
  });
});
