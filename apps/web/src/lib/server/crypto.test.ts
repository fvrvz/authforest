import { hash as hashBcrypt } from "bcryptjs";
import { SignJWT } from "jose";
import { describe, expect, it, vi } from "vitest";

vi.mock("void/env", () => ({
  env: { JWT_SECRET: "local-validation-only-secret" },
}));
import {
  hashPassword,
  needsPasswordRehash,
  signHs256Jwt,
  verifyHs256Jwt,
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
    expect(needsPasswordRehash(`${prefix}$100000$${salt}$${derivedKey}`)).toBe(true);
    expect(needsPasswordRehash(passwordHash)).toBe(false);
  });
});

describe("bearer token validation", () => {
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

    await expect(
      verifyHs256Jwt(token, "https://identity.example.test"),
    ).rejects.toThrow("JWT must be an access token");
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

    await expect(
      verifyHs256Jwt(token, "https://identity.example.test"),
    ).rejects.toThrow();
  });
});
