import { describe, expect, it } from "vite-plus/test";
import {
  buildOtpAuthUri,
  currentTotpStep,
  decodeBase32,
  encodeBase32,
  generateRecoveryCodes,
  generateTotpCode,
  generateTotpSecret,
  normalizeRecoveryCode,
  verifyTotpCode,
} from "./totp";

describe("TOTP helper (RFC 6238)", () => {
  it("round-trips base32 encoding and rejects invalid input", () => {
    const raw = new TextEncoder().encode("12345678901234567890");
    const encoded = encodeBase32(raw);
    expect(encoded).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(new TextDecoder().decode(decodeBase32(encoded) ?? new Uint8Array())).toBe(
      "12345678901234567890",
    );
    expect(decodeBase32("invalid!@#")).toBeNull();
  });

  it("matches the RFC 6238 SHA-1 test vector", async () => {
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    // RFC 6238 Appendix B: T = 59s -> 8-digit 94287082, 6-digit 287082
    expect(await generateTotpCode(secret, 59_000, 8)).toBe("94287082");
    expect(await generateTotpCode(secret, 59_000, 6)).toBe("287082");
  });

  it("verifies codes within the skew window and enforces replay protection", async () => {
    const secret = generateTotpSecret();
    const nowMs = 1_700_000_000_000;
    const step = currentTotpStep(nowMs);
    const code = await generateTotpCode(secret, nowMs);

    const accepted = await verifyTotpCode(secret, code, { timeMs: nowMs });
    expect(accepted).toEqual({ valid: true, step });

    const replayed = await verifyTotpCode(secret, code, { timeMs: nowMs, lastUsedStep: step });
    expect(replayed).toEqual({ valid: false });

    const nextWindow = await verifyTotpCode(secret, code, { timeMs: nowMs + 30_000 });
    expect(nextWindow).toEqual({ valid: true, step });

    const expired = await verifyTotpCode(secret, code, { timeMs: nowMs + 90_000 });
    expect(expired).toEqual({ valid: false });
  });

  it("builds standard otpauth URIs and formatted recovery codes", () => {
    const secret = "JBSWY3DPEHPK3PXP";
    const uri = buildOtpAuthUri({
      issuer: "AuthForest",
      accountName: "admin@fayso.org",
      secret,
    });
    expect(uri).toContain("otpauth://totp/AuthForest:admin%40fayso.org?");
    expect(uri).toContain(`secret=${secret}`);

    const codes = generateRecoveryCodes(8);
    expect(codes).toHaveLength(8);
    for (const code of codes) {
      expect(code).toMatch(/^[A-Z2-7]{4}-[A-Z2-7]{4}$/);
      expect(normalizeRecoveryCode(code.toLowerCase())).toHaveLength(8);
    }
  });
});
