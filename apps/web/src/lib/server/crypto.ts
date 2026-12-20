import { compare as compareBcrypt, getRounds as getBcryptRounds, truncates } from "bcryptjs";
import {
  SignJWT,
  decodeJwt,
  errors as joseErrors,
  exportJWK,
  generateKeyPair,
  importJWK,
  jwtVerify,
} from "jose";
import type { JWK, JWTPayload } from "jose";
import * as v from "valibot";
import { env } from "void/env";
import { devJwkStore } from "./kv-stores";

const JwkObjectSchema = v.record(v.string(), v.unknown());

const PBKDF2_ITERATIONS = 600_000;
const MAX_PBKDF2_ITERATIONS = 1_000_000;
const PBKDF2_PREFIX = "pbkdf2_sha256";
const BCRYPT_HASH_PATTERN = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;
const PBKDF2_SALT_PATTERN = /^[A-Za-z0-9_-]{22}$/;
const PBKDF2_DERIVED_KEY_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const MAX_LEGACY_BCRYPT_ROUNDS = 12;
const MANAGEMENT_API_AUDIENCE = "authforest-api";

type TokenUse = "access" | "refresh" | "id";

export class InvalidOidcAccessTokenError extends Error {
  constructor() {
    super("Invalid or expired OIDC access token");
    this.name = "InvalidOidcAccessTokenError";
  }
}

export class InvalidOidcIdTokenHintError extends Error {
  constructor() {
    super("Invalid OIDC ID-token hint");
    this.name = "InvalidOidcIdTokenHintError";
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replaceAll("-", "+").replaceAll("_", "/");
  const mod = padded.length % 4;
  const normalized = mod === 0 ? padded : `${padded}${"=".repeat(4 - mod)}`;
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

export function constantTimeEqualStrings(a: string, b: string): boolean {
  return constantTimeEqual(new TextEncoder().encode(a), new TextEncoder().encode(b));
}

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
  const actual = await derivePbkdf2(password, salt, iterations);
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

export async function verifyPkceS256(
  codeVerifier: string,
  expectedChallenge: string,
): Promise<boolean> {
  if (
    !/^[A-Za-z0-9._~-]{43,128}$/.test(codeVerifier) ||
    !/^[A-Za-z0-9_-]{43}$/.test(expectedChallenge)
  ) {
    return false;
  }
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier));
  return constantTimeEqual(new Uint8Array(digest), fromBase64Url(expectedChallenge));
}

export function generateOpaqueToken(byteLength = 32): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(byteLength)));
}

export async function hashOpaqueToken(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return toBase64Url(new Uint8Array(digest));
}

let cachedKeyPair:
  | {
      kid: string;
      privateKey: CryptoKey | Uint8Array;
      publicJwk: JWK;
    }
  | undefined;

export async function getSigningKeyMaterial() {
  if (cachedKeyPair) {
    return cachedKeyPair;
  }

  let privateJwk: JWK | undefined;
  let kid = "authforest-key-1";

  const configured = env.OIDC_JWK_PRIVATE;
  if (configured) {
    const raw: unknown = JSON.parse(configured);
    const parsed = v.parse(JwkObjectSchema, raw);
    const jwk: JWK = { ...parsed };
    privateJwk = jwk;
    const jwkKid = typeof jwk.kid === "string" && jwk.kid.length > 0 ? jwk.kid : undefined;
    const configuredKid = env.OIDC_JWK_KID?.trim();
    if (jwkKid && configuredKid && jwkKid !== configuredKid) {
      throw new Error("OIDC_JWK_KID must match the key ID in OIDC_JWK_PRIVATE");
    }
    kid = jwkKid ?? configuredKid ?? kid;
  } else {
    if (!import.meta.env.DEV) {
      throw new Error("OIDC_JWK_PRIVATE must be configured for production signing");
    }

    const stored = await devJwkStore.get("active");
    if (stored) {
      privateJwk = stored.privateJwk;
      kid = stored.kid;
    } else {
      const generated = await generateKeyPair("RS256", { modulusLength: 2048, extractable: true });
      const exported = await exportJWK(generated.privateKey);
      kid = `af-${crypto.randomUUID().slice(0, 8)}`;
      exported.kid = kid;
      exported.alg = "RS256";
      exported.use = "sig";
      privateJwk = exported;
      await devJwkStore.put("active", { privateJwk: exported, kid });
    }
  }

  const privateKey = await importJWK(privateJwk, "RS256");
  const { d: _d, p: _p, q: _q, dp: _dp, dq: _dq, qi: _qi, oth: _oth, ...pubFields } = privateJwk;
  const publicJwk: JWK = {
    ...pubFields,
    kty: privateJwk.kty ?? "RSA",
    use: "sig",
    alg: "RS256",
    kid,
  };

  cachedKeyPair = {
    kid,
    privateKey,
    publicJwk,
  };
  return cachedKeyPair;
}

export async function getPublicJwks(): Promise<{ keys: Array<JWK> }> {
  const { publicJwk } = await getSigningKeyMaterial();
  return { keys: [publicJwk] };
}

export async function signRs256Jwt(
  payload: JWTPayload,
  expiresInSeconds: number,
  issuer: string,
  audience: string | ReadonlyArray<string>,
  tokenUse: TokenUse,
): Promise<string> {
  assertValidExpiry(expiresInSeconds);
  assertValidIssuer(issuer);
  assertValidSubject(payload);
  assertValidAudience(audience);
  const { kid, privateKey } = await getSigningKeyMaterial();
  const builder = new SignJWT({ ...payload, token_use: tokenUse })
    .setProtectedHeader({ alg: "RS256", kid, typ: "JWT" })
    .setJti(crypto.randomUUID())
    .setIssuedAt()
    .setIssuer(issuer)
    .setAudience(typeof audience === "string" ? audience : [...audience])
    .setExpirationTime(`${expiresInSeconds}s`);
  return builder.sign(privateKey);
}

export async function verifyRs256Jwt(token: string, expectedIssuer: string): Promise<JWTPayload> {
  assertValidIssuer(expectedIssuer);
  const { publicJwk } = await getSigningKeyMaterial();
  const key = await importJWK(publicJwk, "RS256");
  const { payload } = await jwtVerify(token, key, {
    algorithms: ["RS256"],
    issuer: expectedIssuer,
    audience: MANAGEMENT_API_AUDIENCE,
    requiredClaims: ["aud", "exp", "iat", "jti", "sub", "token_use"],
  });
  assertValidAccessTokenClaims(payload);
  return payload;
}

export async function verifyOidcAccessToken(
  token: string,
  expectedIssuer: string,
): Promise<JWTPayload> {
  assertValidIssuer(expectedIssuer);
  const { publicJwk } = await getSigningKeyMaterial();
  const key = await importJWK(publicJwk, "RS256");
  let payload: JWTPayload;
  try {
    ({ payload } = await jwtVerify(token, key, {
      algorithms: ["RS256"],
      issuer: expectedIssuer,
      requiredClaims: ["aud", "exp", "iat", "jti", "sub", "token_use", "client_id", "scope"],
    }));
  } catch (error) {
    if (error instanceof joseErrors.JOSEError) {
      throw new InvalidOidcAccessTokenError();
    }
    throw error;
  }

  const audiences =
    typeof payload.aud === "string" ? [payload.aud] : Array.isArray(payload.aud) ? payload.aud : [];
  if (
    typeof payload.jti !== "string" ||
    payload.jti.length === 0 ||
    typeof payload.sub !== "string" ||
    payload.sub.trim().length === 0 ||
    payload.token_use !== "access" ||
    typeof payload.client_id !== "string" ||
    payload.client_id.trim().length === 0 ||
    typeof payload.scope !== "string" ||
    audiences.length !== 1 ||
    audiences[0] !== payload.client_id
  ) {
    throw new InvalidOidcAccessTokenError();
  }

  return payload;
}

export async function verifyOidcIdTokenHint(
  token: string,
  expectedIssuer: string,
): Promise<{ readonly subject: string; readonly clientId: string; readonly expired: boolean }> {
  assertValidIssuer(expectedIssuer);
  if (token.length > 8_192) {
    throw new InvalidOidcIdTokenHintError();
  }

  let unverifiedPayload: JWTPayload;
  try {
    unverifiedPayload = decodeJwt(token);
  } catch (error) {
    if (error instanceof joseErrors.JOSEError) {
      throw new InvalidOidcIdTokenHintError();
    }
    throw error;
  }

  const expiresAt = unverifiedPayload.exp;
  if (
    typeof expiresAt !== "number" ||
    !Number.isFinite(expiresAt) ||
    !Number.isFinite(expiresAt * 1000) ||
    Math.abs(expiresAt * 1000) > 8.64e15
  ) {
    throw new InvalidOidcIdTokenHintError();
  }
  const verificationTime = Math.min(Date.now(), expiresAt * 1000 - 1_000);
  const { publicJwk } = await getSigningKeyMaterial();
  const key = await importJWK(publicJwk, "RS256");
  let payload: JWTPayload;
  try {
    ({ payload } = await jwtVerify(token, key, {
      algorithms: ["RS256"],
      issuer: expectedIssuer,
      currentDate: new Date(verificationTime),
      requiredClaims: ["aud", "exp", "iat", "jti", "sub", "token_use"],
    }));
  } catch (error) {
    if (error instanceof joseErrors.JOSEError) {
      throw new InvalidOidcIdTokenHintError();
    }
    throw error;
  }

  const audiences =
    typeof payload.aud === "string" ? [payload.aud] : Array.isArray(payload.aud) ? payload.aud : [];
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (
    audiences.length !== 1 ||
    typeof audiences[0] !== "string" ||
    audiences[0].trim().length === 0 ||
    typeof payload.sub !== "string" ||
    payload.sub.trim().length === 0 ||
    typeof payload.jti !== "string" ||
    payload.jti.length === 0 ||
    payload.token_use !== "id" ||
    typeof payload.iat !== "number" ||
    payload.iat > nowSeconds + 60 ||
    expiresAt <= payload.iat ||
    expiresAt - payload.iat > 24 * 60 * 60
  ) {
    throw new InvalidOidcIdTokenHintError();
  }

  return {
    subject: payload.sub,
    clientId: audiences[0],
    expired: expiresAt <= nowSeconds,
  };
}

export async function signHs256Jwt(
  payload: JWTPayload,
  expiresInSeconds: number,
  issuer: string,
): Promise<string> {
  assertValidExpiry(expiresInSeconds);
  assertValidIssuer(issuer);
  assertValidSubject(payload);
  const secretBytes = new TextEncoder().encode(env.JWT_SECRET);
  return new SignJWT({ ...payload, token_use: "access" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setJti(crypto.randomUUID())
    .setIssuedAt()
    .setIssuer(issuer)
    .setAudience(MANAGEMENT_API_AUDIENCE)
    .setExpirationTime(`${expiresInSeconds}s`)
    .sign(secretBytes);
}

export async function verifyHs256Jwt(token: string, expectedIssuer: string): Promise<JWTPayload> {
  assertValidIssuer(expectedIssuer);
  const secretBytes = new TextEncoder().encode(env.JWT_SECRET);
  const { payload } = await jwtVerify(token, secretBytes, {
    algorithms: ["HS256"],
    issuer: expectedIssuer,
    audience: MANAGEMENT_API_AUDIENCE,
    requiredClaims: ["aud", "exp", "iat", "jti", "sub", "token_use"],
  });
  assertValidAccessTokenClaims(payload);
  return payload;
}

function assertValidAccessTokenClaims(payload: JWTPayload): void {
  assertValidSubject(payload);
  if (typeof payload.jti !== "string" || payload.jti.length === 0) {
    throw new Error("JWT ID is required");
  }
  if (payload.token_use !== "access") {
    throw new Error("JWT must be an access token");
  }
  if (!hasValidAudience(payload.aud)) {
    throw new Error("JWT audience is required");
  }
}

function assertValidSubject(payload: JWTPayload): void {
  if (typeof payload.sub !== "string" || payload.sub.trim().length === 0) {
    throw new Error("JWT subject is required");
  }
}

function assertValidIssuer(issuer: string): void {
  if (issuer.trim().length === 0) {
    throw new Error("JWT issuer is required");
  }
}

function assertValidAudience(audience: string | ReadonlyArray<string>): void {
  const values = typeof audience === "string" ? [audience] : audience;
  if (values.length === 0 || values.some((value) => value.trim().length === 0)) {
    throw new Error("JWT audience must contain a non-empty value");
  }
}

function hasValidAudience(audience: JWTPayload["aud"]): boolean {
  if (typeof audience === "string") {
    return audience.trim().length > 0;
  }
  return (
    Array.isArray(audience) &&
    audience.length > 0 &&
    audience.every((value) => typeof value === "string" && value.trim().length > 0)
  );
}

function assertValidExpiry(expiresInSeconds: number): void {
  if (!Number.isSafeInteger(expiresInSeconds) || expiresInSeconds <= 0) {
    throw new RangeError("Token expiry must be a positive safe integer in seconds");
  }
}
