import { describe, expect, it } from "vite-plus/test";
import { readLogoutRequest } from "#server/oidc-logout-service";

describe("OIDC logout request parsing", () => {
  it("parses GET parameters and preserves an explicitly empty state", async () => {
    const request = new Request(
      "https://identity.example.test/oauth2/logout?client_id=client-1&state=",
    );

    await expect(readLogoutRequest(request)).resolves.toEqual({
      ok: true,
      value: {
        idTokenHint: undefined,
        clientId: "client-1",
        postLogoutRedirectUri: undefined,
        state: "",
        confirmationToken: undefined,
      },
    });
  });

  it("parses POST form fields and rejects duplicate security-sensitive parameters", async () => {
    const valid = new Request("https://identity.example.test/oauth2/logout", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "client_id=client-1&post_logout_redirect_uri=https%3A%2F%2Fclient.example%2Flogout&state=state-1",
    });
    const duplicate = new Request("https://identity.example.test/oauth2/logout", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "client_id=client-1&client_id=client-2",
    });
    const unsupported = new Request("https://identity.example.test/oauth2/logout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });

    await expect(readLogoutRequest(valid)).resolves.toMatchObject({
      ok: true,
      value: {
        clientId: "client-1",
        postLogoutRedirectUri: "https://client.example/logout",
        state: "state-1",
      },
    });
    await expect(readLogoutRequest(duplicate)).resolves.toEqual({ ok: false });
    await expect(readLogoutRequest(unsupported)).resolves.toEqual({ ok: false });
  });
});
