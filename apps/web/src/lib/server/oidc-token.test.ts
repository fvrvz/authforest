import { describe, expect, it } from "vite-plus/test";
import { parseClientAuthentication, readTokenRequestForm } from "#server/oidc-token";

describe("OIDC token request parsing", () => {
  it("parses a URL-encoded authorization-code request", async () => {
    const request = new Request("https://identity.example.test/oauth2/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "grant_type=authorization_code&code=code123&redirect_uri=https%3A%2F%2Fclient.example%2Fcallback&code_verifier=abc",
    });

    await expect(readTokenRequestForm(request)).resolves.toEqual({
      ok: true,
      value: {
        grantType: "authorization_code",
        code: "code123",
        refreshToken: undefined,
        redirectUri: "https://client.example/callback",
        codeVerifier: "abc",
        clientId: undefined,
        clientSecret: undefined,
        scope: undefined,
        token: undefined,
        tokenTypeHint: undefined,
      },
    });
  });

  it("parses refresh-token grant fields", async () => {
    const request = new Request("https://identity.example.test/oauth2/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "grant_type=refresh_token&refresh_token=opaque-token&scope=openid%20profile",
    });

    await expect(readTokenRequestForm(request)).resolves.toEqual({
      ok: true,
      value: {
        grantType: "refresh_token",
        code: undefined,
        refreshToken: "opaque-token",
        redirectUri: undefined,
        codeVerifier: undefined,
        clientId: undefined,
        clientSecret: undefined,
        scope: "openid profile",
        token: undefined,
        tokenTypeHint: undefined,
      },
    });
  });

  it("parses RFC 7009 revocation request fields", async () => {
    const request = new Request("https://identity.example.test/oauth2/revoke", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "token=opaque-token&token_type_hint=refresh_token&client_id=client-1",
    });

    await expect(readTokenRequestForm(request)).resolves.toMatchObject({
      ok: true,
      value: {
        token: "opaque-token",
        tokenTypeHint: "refresh_token",
        clientId: "client-1",
      },
    });
  });

  it("rejects duplicate security-sensitive parameters and unsupported media types", async () => {
    const duplicate = new Request("https://identity.example.test/oauth2/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "grant_type=authorization_code&code=one&code=two",
    });
    const json = new Request("https://identity.example.test/oauth2/token", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });

    await expect(readTokenRequestForm(duplicate)).resolves.toEqual({ ok: false });
    await expect(readTokenRequestForm(json)).resolves.toEqual({ ok: false });
  });

  it("rejects oversized form bodies before parsing", async () => {
    const request = new Request("https://identity.example.test/oauth2/token", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "content-length": "9000",
      },
      body: "grant_type=authorization_code",
    });

    await expect(readTokenRequestForm(request)).resolves.toEqual({ ok: false });
  });
});

describe("OIDC client authentication parsing", () => {
  it("decodes RFC 6749 Basic credentials and rejects conflicting methods", () => {
    const header = `Basic ${btoa("my%20client:secret%3Avalue")}`;

    expect(parseClientAuthentication(header, {})).toEqual({
      ok: true,
      value: {
        method: "client_secret_basic",
        clientId: "my client",
        clientSecret: "secret:value",
      },
    });
    expect(
      parseClientAuthentication(header, { clientId: "my client", clientSecret: undefined }),
    ).toEqual({ ok: false });
  });

  it("distinguishes public clients from client_secret_post authentication", () => {
    expect(parseClientAuthentication(null, { clientId: "public-client" })).toEqual({
      ok: true,
      value: { method: "none", clientId: "public-client" },
    });
    expect(
      parseClientAuthentication(null, {
        clientId: "confidential-client",
        clientSecret: "secret",
      }),
    ).toEqual({
      ok: true,
      value: {
        method: "client_secret_post",
        clientId: "confidential-client",
        clientSecret: "secret",
      },
    });
    expect(parseClientAuthentication(null, { clientSecret: "secret" })).toEqual({ ok: false });
  });
});
