import { compare as compareBcrypt, getRounds as getBcryptRounds, truncates } from "bcryptjs";
import { constantTimeEqual, fromBase64Url, toBase64Url } from "./crypto-encoding";

const PBKDF2_ITERATIONS = 100_000;
const MAX_PBKDF2_ITERATIONS = 1_000_000;
const PBKDF2_PREFIX = "pbkdf2_sha256";
const BCRYPT_HASH_PATTERN = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;
const PBKDF2_SALT_PATTERN = /^[A-Za-z0-9_-]{22}$/;
const PBKDF2_DERIVED_KEY_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const MAX_LEGACY_BCRYPT_ROUNDS = 12;

export const PASSKEY_ONLY_PASSWORD_HASH = "!passkey-only";

async function derivePbkdf2(
  password: string,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const saltBuf = new Uint8Array(salt);
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBuf,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    256,
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await derivePbkdf2(password, salt, PBKDF2_ITERATIONS);
  return `${PBKDF2_PREFIX}$${PBKDF2_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(derived)}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (BCRYPT_HASH_PATTERN.test(storedHash)) {
    const rounds = getBcryptRounds(storedHash);
    if (rounds < 4 || rounds > MAX_LEGACY_BCRYPT_ROUNDS || truncates(password)) {
      return false;
    }
    return compareBcrypt(password, storedHash);
  }

  const parts = storedHash.split("$");
  if (parts.length !== 4 || parts[0] !== PBKDF2_PREFIX) {
    return false;
  }
  const iterationText = parts[1] ?? "";
  const saltText = parts[2] ?? "";
  const expectedText = parts[3] ?? "";
  if (
    !/^\d+$/.test(iterationText) ||
    !PBKDF2_SALT_PATTERN.test(saltText) ||
    !PBKDF2_DERIVED_KEY_PATTERN.test(expectedText)
  ) {
    return false;
  }
  const iterations = Number(iterationText);
  if (
    !Number.isSafeInteger(iterations) ||
    iterations < 10_000 ||
    iterations > MAX_PBKDF2_ITERATIONS
  ) {
    return false;
  }
  const salt = fromBase64Url(saltText);
  const expected = fromBase64Url(expectedText);
  let actual: Uint8Array;
  try {
    actual = await derivePbkdf2(password, salt, iterations);
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "NotSupportedError") {
      return false;
    }
    throw cause;
  }
  return constantTimeEqual(actual, expected);
}

export function needsPasswordRehash(storedHash: string): boolean {
  if (BCRYPT_HASH_PATTERN.test(storedHash)) {
    return true;
  }
  const parts = storedHash.split("$");
  if (parts.length !== 4 || parts[0] !== PBKDF2_PREFIX) {
    return false;
  }
  const iterations = Number(parts[1]);
  return Number.isSafeInteger(iterations) && iterations < PBKDF2_ITERATIONS;
}
