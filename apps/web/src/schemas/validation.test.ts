import { describe, expect, it } from "vite-plus/test";
import * as v from "valibot";
import { LoginSchema } from "#schemas/auth.schema";
import { AuthorizeQuerySchema, RegisterClientSchema } from "#schemas/oauth.schema";

describe("shared Valibot schemas", () => {
  it("trims login identifiers without modifying passwords", () => {
    const result = v.safeParse(LoginSchema, {
      username: "  user@example.com ",
      password: "  secret  ",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.output).toEqual({
        username: "user@example.com",
        password: "  secret  ",
      });
    }
  });

  it("parses client redirect URIs and applies client defaults", () => {
    const result = v.safeParse(RegisterClientSchema, {
      clientName: "Example App",
      redirectUris: "https://example.com/callback, https://example.com/return",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.output).toMatchObject({
        clientName: "Example App",
        clientType: "confidential",
        redirectUris: ["https://example.com/callback", "https://example.com/return"],
        scopes: "openid profile email",
      });
    }
  });

  it("rejects malformed client redirect URIs", () => {
    const result = v.safeParse(RegisterClientSchema, {
      clientName: "Example App",
      redirectUris: "not a URL",
    });

    expect(result.success).toBe(false);
  });

  it("defaults an omitted authorization scope to openid", () => {
    const result = v.safeParse(AuthorizeQuerySchema, {});

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.output.scope).toBe("openid");
    }
  });

  it("rejects malformed PKCE challenges in authorization requests", () => {
    const result = v.safeParse(AuthorizeQuerySchema, {
      codeChallenge: "not-a-sha256-challenge",
      codeChallengeMethod: "S256",
    });

    expect(result.success).toBe(false);
  });
});
