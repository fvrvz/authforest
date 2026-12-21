import { lte, sql } from "drizzle-orm";
import { db } from "void/db";
import { env } from "void/env";
import { authLoginRateLimits } from "@schema";

const WINDOW_MS = 15 * 60 * 1000;
const ACCOUNT_ATTEMPT_LIMIT = 10;
const ADDRESS_ATTEMPT_LIMIT = 30;

interface RateLimitBucket {
  readonly key: string;
  readonly limit: number;
}

interface RateLimitResult {
  readonly limited: boolean;
  readonly retryAfterSeconds: number;
}

async function hashRateLimitKey(key: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(env.JWT_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(key));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function consumeBucket(
  bucket: RateLimitBucket,
  nowMs: number,
): Promise<RateLimitResult> {
  const keyHash = await hashRateLimitKey(bucket.key);
  const resetBefore = nowMs - WINDOW_MS;
  const nextExpiry = nowMs + WINDOW_MS;
  const row = await db
    .insert(authLoginRateLimits)
    .values({
      keyHash,
      windowStartedAt: nowMs,
      attemptCount: 1,
      expiresAt: nextExpiry,
    })
    .onConflictDoUpdate({
      target: authLoginRateLimits.keyHash,
      set: {
        windowStartedAt: sql`CASE WHEN ${authLoginRateLimits.windowStartedAt} <= ${resetBefore} THEN ${nowMs} ELSE ${authLoginRateLimits.windowStartedAt} END`,
        attemptCount: sql`CASE WHEN ${authLoginRateLimits.windowStartedAt} <= ${resetBefore} THEN 1 ELSE ${authLoginRateLimits.attemptCount} + 1 END`,
        expiresAt: sql`CASE WHEN ${authLoginRateLimits.windowStartedAt} <= ${resetBefore} THEN ${nextExpiry} ELSE ${authLoginRateLimits.expiresAt} END`,
      },
    })
    .returning({
      attemptCount: authLoginRateLimits.attemptCount,
      windowStartedAt: authLoginRateLimits.windowStartedAt,
    })
    .get();

  if (!row) {
    throw new Error("Unable to record authentication attempt");
  }

  return {
    limited: row.attemptCount > bucket.limit,
    retryAfterSeconds: Math.max(
      1,
      Math.ceil((row.windowStartedAt + WINDOW_MS - nowMs) / 1000),
    ),
  };
}

export async function consumeLoginRateLimit(
  identifier: string,
  clientAddress: string,
  nowMs = Date.now(),
): Promise<RateLimitResult> {
  if (identifier.trim().length === 0 || clientAddress.trim().length === 0) {
    throw new Error("Login rate limiting requires an identifier and client address");
  }

  const buckets: RateLimitBucket[] = [
    {
      key: `account:${identifier.trim().toLowerCase()}`,
      limit: ACCOUNT_ATTEMPT_LIMIT,
    },
    { key: `address:${clientAddress.trim()}`, limit: ADDRESS_ATTEMPT_LIMIT },
  ];
  const results: RateLimitResult[] = [];
  for (const bucket of buckets) {
    results.push(await consumeBucket(bucket, nowMs));
  }

  await db.delete(authLoginRateLimits).where(lte(authLoginRateLimits.expiresAt, nowMs)).run();

  const limitedResults = results.filter((result) => result.limited);
  return {
    limited: limitedResults.length > 0,
    retryAfterSeconds: Math.max(0, ...limitedResults.map((result) => result.retryAfterSeconds)),
  };
}

export async function consumePasskeyRateLimit(clientAddress: string | null): Promise<RateLimitResult> {
  if (typeof clientAddress !== "string" || !clientAddress.trim()) {
    throw new Error("Passkey rate limiting requires a client address");
  }
  const nowMs = Date.now();
  const result = await consumeBucket(
    { key: `passkey-address:${clientAddress.trim()}`, limit: ADDRESS_ATTEMPT_LIMIT },
    nowMs,
  );
  await db.delete(authLoginRateLimits).where(lte(authLoginRateLimits.expiresAt, nowMs)).run();
  return result;
}
