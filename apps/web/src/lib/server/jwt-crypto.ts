import { SignJWT, decodeJwt, errors as joseErrors, importJWK, jwtVerify } from "jose";
import type { JWTPayload } from "jose";
import { env } from "void/env";
import { getSigningKeyMaterial } from "./signing-keys";

type TokenUse = "access" | "refresh" | "id";

const MANAGEMENT_API_AUDIENCE = "authforest-api";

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
