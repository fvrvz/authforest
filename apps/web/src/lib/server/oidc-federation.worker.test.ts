/// <reference types="@cloudflare/vitest-plugin/types" />

import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import { withFrameworkRequest } from "void/_env";

const issuer = "https://identity.example.test";

function fetchWorker(request: Request): Promise<Response> {
  return withFrameworkRequest(env, () => exports.default.fetch(request));
}

describe("upstream OIDC federation runtime endpoints", () => {
  it("returns 404 for unknown/disabled federation providers and rejects invalid/missing callback state", async () => {
    const missingProvider = await fetchWorker(
      new Request(`${issuer}/oauth2/federation/unknown-org/google`, { redirect: "manual" }),
    );
    expect(missingProvider.status).toBe(404);

    const missingParams = await fetchWorker(
      new Request(`${issuer}/oauth2/federation/callback`, { redirect: "manual" }),
    );
    expect(missingParams.status).toBe(400);

    const upstreamError = await fetchWorker(
      new Request(`${issuer}/oauth2/federation/callback?error=access_denied`, { redirect: "manual" }),
    );
    expect(upstreamError.status).toBe(400);

    const invalidState = await fetchWorker(
      new Request(`${issuer}/oauth2/federation/callback?code=fake-code&state=bogus-state`, {
        redirect: "manual",
      }),
    );
    expect(invalidState.status).toBe(400);
  });
});
