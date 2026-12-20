import { describe, expect, it } from "vite-plus/test";
import { parseRegisteredUris } from "#server/oidc-client-config";

describe("OAuth client redirect configuration", () => {
  it("accepts only JSON arrays of safe redirect URIs", () => {
    expect(parseRegisteredUris('["https://client.example/logout"]')).toEqual([
      "https://client.example/logout",
    ]);
    expect(parseRegisteredUris('["javascript:alert(1)"]')).toBeNull();
    expect(parseRegisteredUris("{invalid")).toBeNull();
  });
});
