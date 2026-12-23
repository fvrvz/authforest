import { constantTimeEqualStrings } from "./crypto-encoding";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const TOTP_PERIOD_SECONDS = 30;
const TOTP_DIGITS = 6;
const RECOVERY_CODE_COUNT = 8;

export function encodeBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(input: string): Uint8Array<ArrayBuffer> | null {
  const cleaned = input.replace(/[\s-]+/g, "").replace(/=+$/, "").toUpperCase();
  if (!cleaned || !/^[A-Z2-7]+$/.test(cleaned)) {
    return null;
  }
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char);
    if (idx === -1) return null;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  const buffer = new ArrayBuffer(out.length);
  const bytes = new Uint8Array(buffer);
  bytes.set(out);
  return bytes;
}

export function generateTotpSecret(byteLength = 20): string {
  return encodeBase32(crypto.getRandomValues(new Uint8Array(byteLength)));
}

export function buildOtpAuthUri(params: {
  issuer: string;
  accountName: string;
  secret: string;
}): string {
  const issuer = params.issuer.trim();
  const account = params.accountName.trim();
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const search = new URLSearchParams({
    secret: params.secret,
    issuer,
    algorithm: "SHA1",
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  });
  return `otpauth://totp/${label}?${search.toString()}`;
}

export function currentTotpStep(timeMs = Date.now(), periodSeconds = TOTP_PERIOD_SECONDS): number {
  return Math.floor(timeMs / 1000 / periodSeconds);
}

async function computeHotp(
  secretBytes: Uint8Array<ArrayBuffer>,
  counter: number,
  digits = TOTP_DIGITS,
): Promise<string> {
  const counterBuffer = new ArrayBuffer(8);
  const view = new DataView(counterBuffer);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  view.setUint32(0, high, false);
  view.setUint32(4, low, false);

  const key = await crypto.subtle.importKey(
    "raw",
    secretBytes,
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const hmac = new Uint8Array(await crypto.subtle.sign("HMAC", key, counterBuffer));
  const lastByte = hmac[hmac.length - 1] ?? 0;
  const offset = lastByte & 0x0f;
  const binary =
    (((hmac[offset] ?? 0) & 0x7f) << 24) |
    (((hmac[offset + 1] ?? 0) & 0xff) << 16) |
    (((hmac[offset + 2] ?? 0) & 0xff) << 8) |
    ((hmac[offset + 3] ?? 0) & 0xff);
  const modulus = 10 ** digits;
  return String(binary % modulus).padStart(digits, "0");
}

export async function generateTotpCode(
  secretBase32: string,
  timeMs = Date.now(),
  digits = TOTP_DIGITS,
): Promise<string> {
  const secretBytes = decodeBase32(secretBase32);
  if (!secretBytes) {
    throw new Error("Invalid base32 TOTP secret.");
  }
  const step = currentTotpStep(timeMs);
  return computeHotp(secretBytes, step, digits);
}

export async function verifyTotpCode(
  secretBase32: string,
  code: string,
  options: { window?: number; timeMs?: number; lastUsedStep?: number | null } = {},
): Promise<{ valid: true; step: number } | { valid: false }> {
  const normalized = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(normalized)) {
    return { valid: false };
  }
  const secretBytes = decodeBase32(secretBase32);
  if (!secretBytes) {
    return { valid: false };
  }
  const window = options.window ?? 1;
  const baseStep = currentTotpStep(options.timeMs ?? Date.now());
  for (let delta = -window; delta <= window; delta += 1) {
    const step = baseStep + delta;
    if (step < 0) continue;
    if (options.lastUsedStep !== null && options.lastUsedStep !== undefined && step <= options.lastUsedStep) {
      continue;
    }
    const candidate = await computeHotp(secretBytes, step, TOTP_DIGITS);
    if (constantTimeEqualStrings(normalized, candidate)) {
      return { valid: true, step };
    }
  }
  return { valid: false };
}

export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const bytes = crypto.getRandomValues(new Uint8Array(5));
    const raw = encodeBase32(bytes).slice(0, 8);
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return codes;
}

export function normalizeRecoveryCode(code: string): string {
  return code.replace(/[\s-]+/g, "").toUpperCase();
}
