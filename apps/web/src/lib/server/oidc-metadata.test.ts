import { describe, expect, it } from "vite-plus/test";
import { buildOpenIdConfiguration } from "#server/oidc-metadata";

describe("OpenID Provider metadata", () => {
  it("publishes the v1-compatible endpoints and capabilities", () => {
    const metadata = buildOpenIdConfiguration("https://identity.example.test/");

    expect(metadata).toMatchObject({
      issuer: "https://identity.example.test",
      authorization_endpoint: "https://identity.example.test/oauth2/authorize",
      token_endpoint: "https://identity.example.test/oauth2/token",
      userinfo_endpoint: "https://identity.example.test/oauth2/userinfo",
      revocation_endpoint: "https://identity.example.test/oauth2/revoke",
      end_session_endpoint: "https://identity.example.test/oauth2/logout",
      jwks_uri: "https://identity.example.test/.well-known/jwks.json",
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      subject_types_supported: ["public"],
      id_token_signing_alg_values_supported: ["RS256"],
      token_endpoint_auth_methods_supported: ["client_secret_basic", "client_secret_post", "private_key_jwt", "none"],
      token_endpoint_auth_signing_alg_values_supported: ["ES256"],
      code_challenge_methods_supported: ["S256"],
      scopes_supported: ["openid", "profile", "email", "offline_access", "profile:write"],
    });
  });

  it("removes trailing slashes before composing endpoint URLs", () => {
    const metadata = buildOpenIdConfiguration("https://identity.example.test///");

    expect(metadata.issuer).toBe("https://identity.example.test");
    expect(metadata.jwks_uri).toBe("https://identity.example.test/.well-known/jwks.json");
  });
});
