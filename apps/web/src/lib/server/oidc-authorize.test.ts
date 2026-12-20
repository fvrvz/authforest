import { describe, expect, it } from "vite-plus/test";
import {
  buildAuthorizationCodeRedirect,
  buildAuthorizationErrorRedirect,
  isSafeRedirectUri,
  readSingleQueryParameter,
} from "#server/oidc-authorize";

describe("OIDC authorization request helpers", () => {
  it("rejects duplicate security-sensitive query parameters", () => {
    const result = readSingleQueryParameter(
      new URL("https://identity.example.test/oauth2/authorize?client_id=one&client_id=two"),
      "client_id",
    );

    expect(result).toEqual({ ok: false });
  });

  it("allows HTTPS, loopback HTTP, and registered native-app schemes only", () => {
    expect(isSafeRedirectUri("https://client.example.test/callback")).toBe(true);
    expect(isSafeRedirectUri("http://localhost:5173/callback")).toBe(true);
    expect(isSafeRedirectUri("com.example.app:/oauth/callback")).toBe(true);
    expect(isSafeRedirectUri("http://client.example.test/callback")).toBe(false);
    expect(isSafeRedirectUri("javascript:alert(1)")).toBe(false);
    expect(isSafeRedirectUri("https://client.example.test/callback#fragment")).toBe(false);
  });

  it("preserves callback query parameters and returns OAuth state", () => {
    const success = new URL(
      buildAuthorizationCodeRedirect(
        "https://client.example.test/callback?tenant=primary",
        "opaque-code",
        "client-state",
      ),
    );
    const failure = new URL(
      buildAuthorizationErrorRedirect(
        "https://client.example.test/callback?tenant=primary",
        "invalid_scope",
        "The requested scope is not allowed",
        "client-state",
      ),
    );

    expect(success.searchParams.get("tenant")).toBe("primary");
    expect(success.searchParams.get("code")).toBe("opaque-code");
    expect(success.searchParams.get("state")).toBe("client-state");
    expect(failure.searchParams.get("error")).toBe("invalid_scope");
    expect(failure.searchParams.get("state")).toBe("client-state");
  });
});
