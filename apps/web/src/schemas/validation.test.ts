import { describe, expect, it } from "vite-plus/test";
import * as v from "valibot";
import { LoginSchema } from "#schemas/auth.schema";
import { AdminClientRegistrationSchema } from "#schemas/admin-client.schema";
import { AdminCreateUserSchema, AdminCreateRoleSchema } from "#schemas/admin-user.schema";
import { AuthorizeQuerySchema, RegisterClientSchema } from "#schemas/oauth.schema";
import {
  AuthorizePasskeyVerifySchema,
  PasskeyRegistrationOptionsSchema,
} from "#schemas/passkey.schema";
import { UpdateUserProfileSchema } from "#schemas/user.schema";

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

  it("accepts partial profile updates with valid calendar dates", () => {
    const result = v.safeParse(UpdateUserProfileSchema, {
      firstName: "  Grace ",
      DOB: "1906-12-09",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.output).toEqual({ firstName: "Grace", DOB: "1906-12-09" });
    }
  });

  it("rejects invalid calendar dates in profile updates", () => {
    const result = v.safeParse(UpdateUserProfileSchema, { DOB: "1906-02-29" });

    expect(result.success).toBe(false);
  });

  it("accepts passkey-first admin users without a password", () => {
    const result = v.safeParse(AdminCreateUserSchema, {
      username: "new-user",
      email: "new-user@example.com",
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.output).toMatchObject({
        username: "new-user",
        email: "new-user@example.com",
        firstName: "",
        lastName: "",
      });
    }
  });

  it("applies secure OAuth client form defaults and validates role names", () => {
    const client = v.safeParse(AdminClientRegistrationSchema, {
      clientId: "clicure-production",
      clientName: "CliCure",
      clientType: "public",
      publicKey: "",
      redirectUris: "https://desk.example.com/callback",
      logoutUris: "",
      scopes: "openid profile email",
    });
    const role = v.safeParse(AdminCreateRoleSchema, { name: "support" });
    const invalidRole = v.safeParse(AdminCreateRoleSchema, { name: "A" });

    expect(client.success).toBe(true);
    if (client.success) {
      expect(client.output).toMatchObject({ password: true, passkey: false, refresh: false });
    }
    expect(role.success).toBe(true);
    expect(invalidRole.success).toBe(false);
  });

  it("validates WebAuthn consent and registration options", () => {
    const verify = v.safeParse(AuthorizePasskeyVerifySchema, {
      credential: JSON.stringify({ id: "credential" }),
      consent: "true",
    });
    const rejectedConsent = v.safeParse(AuthorizePasskeyVerifySchema, {
      credential: JSON.stringify({ id: "credential" }),
      consent: "false",
    });
    const registration = v.safeParse(PasskeyRegistrationOptionsSchema, {
      challenge: "challenge",
      rp: { id: "example.com", name: "AuthForest" },
      user: { id: "user", name: "new-user", displayName: "New User" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
      excludeCredentials: [{ id: "credential", type: "public-key", transports: ["internal"] }],
    });

    expect(verify.success).toBe(true);
    expect(rejectedConsent.success).toBe(false);
    expect(registration.success).toBe(true);
  });
});
