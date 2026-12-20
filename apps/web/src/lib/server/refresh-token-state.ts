import { and, eq, exists, gt, isNull, sql } from "drizzle-orm";
import { db } from "void/db";
import { authorizationCodes, refreshTokens } from "@schema";
import { hashOpaqueToken } from "#server/crypto";

export interface NewRefreshToken {
  readonly token: string;
  readonly familyId: string;
  readonly userId: string;
  readonly username: string;
  readonly clientId: string;
  readonly scope: string;
  readonly authTimeMs: number;
  readonly expiresAtMs: number;
}

export interface ConsumeCodeWithRefreshToken {
  readonly code: string;
  readonly codeExpiresAtMs: number;
  readonly clientId: string;
  readonly redirectUri: string;
  readonly codeChallenge: string;
  readonly codeChallengeMethod: string;
  readonly scope: string;
  readonly refreshToken: NewRefreshToken;
}

export async function findRefreshToken(token: string) {
  return db
    .select()
    .from(refreshTokens)
    .where(eq(refreshTokens.jti, await hashOpaqueToken(token)))
    .get();
}

export async function consumeCodeWithRefreshToken(
  input: ConsumeCodeWithRefreshToken,
  nowMs = Date.now(),
): Promise<boolean> {
  const codeHash = await hashOpaqueToken(input.code);
  const tokenHash = await hashOpaqueToken(input.refreshToken.token);
  const now = new Date(nowMs).toISOString();
  const expiry = new Date(input.refreshToken.expiresAtMs).toISOString();
  const issuedAt = new Date(nowMs).toISOString();
  const authTime = new Date(input.refreshToken.authTimeMs).toISOString();
  const codeExpiry = new Date(input.codeExpiresAtMs).toISOString();
  const codeFilter = and(
    eq(authorizationCodes.codeHash, codeHash),
    eq(authorizationCodes.clientId, input.clientId),
    eq(authorizationCodes.redirectUri, input.redirectUri),
    eq(authorizationCodes.codeChallenge, input.codeChallenge),
    eq(authorizationCodes.codeChallengeMethod, input.codeChallengeMethod),
    eq(authorizationCodes.scope, input.scope),
    eq(authorizationCodes.expiresAt, codeExpiry),
    gt(authorizationCodes.expiresAt, now),
  );

  const results = await db.batch([
    db
      .insert(refreshTokens)
      .select(sql`
        SELECT ${tokenHash}, ${input.refreshToken.userId}, ${input.refreshToken.username},
          ${input.refreshToken.clientId}, ${input.scope}, '', ${issuedAt}, ${expiry},
          ${input.refreshToken.familyId}, ${expiry}, ${authTime}, NULL, NULL, NULL
        FROM authorization_codes
        WHERE code_hash = ${codeHash} AND client_id = ${input.clientId}
          AND redirect_uri = ${input.redirectUri}
          AND code_challenge = ${input.codeChallenge}
          AND code_challenge_method = ${input.codeChallengeMethod}
          AND scope = ${input.scope} AND expires_at = ${codeExpiry}
          AND expires_at > ${now}
      `),
    db.delete(authorizationCodes).where(codeFilter),
  ]);

  return results[0]?.meta.changes === 1 && results[1]?.meta.changes === 1;
}

export async function rotateRefreshToken(
  oldToken: string,
  nextToken: NewRefreshToken,
  nowMs = Date.now(),
): Promise<boolean> {
  const oldHash = await hashOpaqueToken(oldToken);
  const nextHash = await hashOpaqueToken(nextToken.token);
  const now = new Date(nowMs).toISOString();
  const expiry = new Date(nextToken.expiresAtMs).toISOString();
  const authTime = new Date(nextToken.authTimeMs).toISOString();
  const activeTokenFilter = and(
    eq(refreshTokens.jti, oldHash),
    eq(refreshTokens.familyId, nextToken.familyId),
    eq(refreshTokens.clientId, nextToken.clientId),
    isNull(refreshTokens.consumedAt),
    isNull(refreshTokens.revokedAt),
    gt(refreshTokens.expiresAt, now),
    gt(refreshTokens.familyExpiresAt, now),
  );
  const consumedTokenFilter = and(
    eq(refreshTokens.jti, oldHash),
    eq(refreshTokens.familyId, nextToken.familyId),
    eq(refreshTokens.consumedAt, now),
    eq(refreshTokens.rotationId, nextHash),
  );

  const results = await db.batch([
    db
      .update(refreshTokens)
      .set({ consumedAt: now, rotationId: nextHash })
      .where(activeTokenFilter),
    db
      .update(refreshTokens)
      .set({ expiresAt: expiry, familyExpiresAt: expiry })
      .where(
        and(
          eq(refreshTokens.familyId, nextToken.familyId),
          exists(db.select({ jti: refreshTokens.jti }).from(refreshTokens).where(consumedTokenFilter)),
        ),
      ),
    db
      .insert(refreshTokens)
      .select(sql`
        SELECT ${nextHash}, ${nextToken.userId}, ${nextToken.username}, ${nextToken.clientId},
          ${nextToken.scope}, '', ${now}, ${expiry}, ${nextToken.familyId}, ${expiry},
          ${authTime}, NULL, NULL, NULL
        WHERE EXISTS (
          SELECT 1 FROM refresh_tokens
          WHERE jti = ${oldHash} AND family_id = ${nextToken.familyId}
            AND consumed_at = ${now} AND rotation_id = ${nextHash}
            AND family_expires_at = ${expiry}
        )
      `),
  ]);

  return results[2]?.meta.changes === 1;
}

export async function revokeRefreshTokenFamily(
  familyId: string,
  nowMs = Date.now(),
): Promise<void> {
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date(nowMs).toISOString() })
    .where(
      and(
        eq(refreshTokens.familyId, familyId),
        gt(refreshTokens.familyExpiresAt, new Date(nowMs).toISOString()),
        isNull(refreshTokens.revokedAt),
      ),
    )
    .run();
}

export async function revokeRefreshToken(
  token: string,
  clientId: string,
  nowMs = Date.now(),
): Promise<boolean> {
  const stored = await findRefreshToken(token);
  if (!stored || stored.clientId !== clientId) {
    return false;
  }

  if (stored.familyId) {
    await revokeRefreshTokenFamily(stored.familyId, nowMs);
    return true;
  }

  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date(nowMs).toISOString() })
    .where(
      and(
        eq(refreshTokens.jti, stored.jti),
        eq(refreshTokens.clientId, clientId),
        isNull(refreshTokens.revokedAt),
      ),
    )
    .run();
  return true;
}
