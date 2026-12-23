import { hash as hashBcrypt } from "bcryptjs";
import { SignJWT } from "jose";
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("void/env", () => ({
  env: { JWT_SECRET: "local-validation-only-secret" },
}));
vi.mock("./kv-stores", () => ({
  devJwkStore: {
    get: vi.fn().mockResolvedValue(null),
    put: vi.fn().mockResolvedValue(undefined),
  },
}));
import {
  generateClientSecret,
  hashClientSecret,
  hashPassword,
  getSigningKeyMaterial,
  needsPasswordRehash,
  signHs256Jwt,
  signRs256Jwt,
  verifyClientSecretHash,
  verifyHs256Jwt,
  verifyOidcAccessToken,
  verifyOidcIdTokenHint,
  verifyPassword,
  verifyPkceS256,
} from "#server/crypto";

const jwtSecret = new TextEncoder().encode("local-validation-only-secret");

describe("password hash compatibility", () => {
  it("verifies v1 Go bcrypt hashes and rejects incorrect passwords", async () => {
    const password = "legacy-password";
    const bcryptHash = await hashBcrypt(password, 4);
    const goCompatibleHash = bcryptHash.replace(/^\$2[aby]\$/, "$2a$");

    await expect(verifyPassword(password, goCompatibleHash)).resolves.toBe(true);
    await expect(verifyPassword("incorrect-password", goCompatibleHash)).resolves.toBe(false);
  });

  it("rejects bcrypt passwords that exceed the legacy 72-byte limit", async () => {
    const password = "a".repeat(72);
    const bcryptHash = await hashBcrypt(password, 4);

    await expect(verifyPassword(`${password}x`, bcryptHash)).resolves.toBe(false);
  });

  it("rejects unsupported bcrypt costs and malformed or over-budget PBKDF2 hashes", async () => {
    const bcryptHash = await hashBcrypt("legacy-password", 4);
    const unsupportedBcryptHash = bcryptHash.replace("$04$", "$03$");
    await expect(verifyPassword("legacy-password", unsupportedBcryptHash)).resolves.toBe(false);

    const passwordHash = await hashPassword("new-password");
    const [prefix, , salt, derivedKey] = passwordHash.split("$");
    await expect(
      verifyPassword("new-password", `${prefix}$1000001$${salt}$${derivedKey}`),
    ).resolves.toBe(false);
    await expect(
      verifyPassword("new-password", `${prefix}$100000$%%%$${derivedKey}`),
    ).resolves.toBe(false);
  });

  it("validates RFC 7636 verifier and S256 challenge formats", async () => {
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    const challenge = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

    await expect(verifyPkceS256(verifier, challenge)).resolves.toBe(true);
    await expect(verifyPkceS256(`${verifier}x`, challenge)).resolves.toBe(false);
    await expect(verifyPkceS256("short", challenge)).resolves.toBe(false);
  });

  it("continues to verify new PBKDF2 hashes", async () => {
    const password = "new-password";
    const passwordHash = await hashPassword(password);

    await expect(verifyPassword(password, passwordHash)).resolves.toBe(true);
    await expect(verifyPassword("incorrect-password", passwordHash)).resolves.toBe(false);
  });

  it("requests rehashing for bcrypt and lower-work-factor PBKDF2 hashes", async () => {
    const bcryptHash = await hashBcrypt("legacy-password", 4);
    const passwordHash = await hashPassword("new-password");
    const [prefix, , salt, derivedKey] = passwordHash.split("$");

    expect(needsPasswordRehash(bcryptHash)).toBe(true);
    expect(needsPasswordRehash(`${prefix}$50000$${salt}$${derivedKey}`)).toBe(true);
    expect(needsPasswordRehash(passwordHash)).toBe(false);
  });

  it("hashes and verifies Workers-safe SHA-256 client secrets", async () => {
    const secret = generateClientSecret();
    expect(secret.startsWith("af_cs_")).toBe(true);
    const hash = await hashClientSecret(secret);
    expect(hash.startsWith("sha256$")).toBe(true);

    await expect(verifyClientSecretHash(secret, hash)).resolves.toBe(true);
    await expect(verifyClientSecretHash(`${secret}x`, hash)).resolves.toBe(false);
    await expect(verifyClientSecretHash(secret, "sha256$invalid")).resolves.toBe(false);
    await expect(verifyClientSecretHash(secret, "pbkdf2_sha256$100000$x$y")).resolves.toBe(false);
  });
});

describe("bearer token validation", () => {
  it("verifies OIDC access tokens only for their client audience and access purpose", async () => {
    const issuer = "https://identity.example.test";
    const claims = { sub: "user-1", client_id: "client-1", scope: "openid profile" };
    const accessToken = await signRs256Jwt(claims, 60, issuer, "client-1", "access");
    const payload = await verifyOidcAccessToken(accessToken, issuer);

    expect(payload.sub).toBe("user-1");
    expect(payload.client_id).toBe("client-1");
    expect(payload.scope).toBe("openid profile");

    const wrongAudience = await signRs256Jwt(claims, 60, issuer, "other-client", "access");
    await expect(verifyOidcAccessToken(wrongAudience, issuer)).rejects.toThrow(
      "Invalid or expired OIDC access token",
    );

    const idToken = await signRs256Jwt(
      { sub: "user-1", client_id: "client-1", scope: "openid" },
      60,
      issuer,
      "client-1",
      "id",
    );
    await expect(verifyOidcAccessToken(idToken, issuer)).rejects.toThrow(
      "Invalid or expired OIDC access token",
    );
  });

  describe("OIDC ID-token hint validation", () => {
    it("verifies the issuer, ID-token purpose, audience, and an expired hint", async () => {
      const issuer = "https://identity.example.test";
      const now = Math.floor(Date.now() / 1000);
      const { kid, privateKey } = await getSigningKeyMaterial();
      const expiredHint = await new SignJWT({ sub: "user-1", token_use: "id" })
        .setProtectedHeader({ alg: "RS256", kid, typ: "JWT" })
        .setIssuer(issuer)
        .setAudience("client-1")
        .setJti("id-token-1")
        .setIssuedAt(now - 120)
        .setExpirationTime(now - 60)
        .sign(privateKey);

      await expect(verifyOidcIdTokenHint(expiredHint, issuer)).resolves.toEqual({
        subject: "user-1",
        clientId: "client-1",
        expired: true,
      });
      await expect(
        verifyOidcIdTokenHint(expiredHint, "https://wrong-issuer.example.test"),
      ).rejects.toThrow("Invalid OIDC ID-token hint");
    });

    it("rejects a signed access token as an ID-token hint", async () => {
      const issuer = "https://identity.example.test";
      const accessToken = await signRs256Jwt(
        { sub: "user-1", client_id: "client-1", scope: "openid" },
        60,
        issuer,
        "client-1",
        "access",
      );

      await expect(verifyOidcIdTokenHint(accessToken, issuer)).rejects.toThrow(
        "Invalid OIDC ID-token hint",
      );
    });
  });

  it("signs and verifies access-only management tokens for the configured issuer", async () => {
    const issuer = "https://identity.example.test";
    const token = await signHs256Jwt({ sub: "user-1" }, 60, issuer);
    const payload = await verifyHs256Jwt(token, issuer);

    expect(payload.token_use).toBe("access");
    await expect(verifyHs256Jwt(token, "https://wrong-issuer.example.test")).rejects.toThrow();
  });

  it("rejects legacy tokens without an explicit token-use claim", async () => {
    const token = await new SignJWT({ sub: "user-1" })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setIssuer("https://identity.example.test")
      .setAudience("authforest-api")
      .setJti("legacy-token")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(jwtSecret);

    await expect(verifyHs256Jwt(token, "https://identity.example.test")).rejects.toThrow();
  });

  it("rejects refresh-use tokens at bearer authentication boundaries", async () => {
    const token = await new SignJWT({ sub: "user-1", token_use: "refresh" })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setIssuer("https://identity.example.test")
      .setAudience("authforest-api")
      .setJti("refresh-token")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(jwtSecret);

    await expect(verifyHs256Jwt(token, "https://identity.example.test")).rejects.toThrow(
      "JWT must be an access token",
    );
  });

  it("rejects tokens issued for a different audience", async () => {
    const token = await new SignJWT({ sub: "user-1", token_use: "access" })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setIssuer("https://identity.example.test")
      .setAudience("another-api")
      .setJti("wrong-audience-token")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(jwtSecret);

    await expect(verifyHs256Jwt(token, "https://identity.example.test")).rejects.toThrow();
  });
});
