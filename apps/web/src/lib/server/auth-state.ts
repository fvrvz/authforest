import { and, eq, gt } from "drizzle-orm";
import { db } from "void/db";
import { authorizationCodes, revokedAccessTokens, uiSessions } from "@schema";
import { hashOpaqueToken } from "#server/crypto";

export interface NewAuthorizationCode {
  readonly code: string;
  readonly clientId: string;
  readonly userId: string;
  readonly username: string;
  readonly redirectUri: string;
  readonly scope: string;
  readonly nonce: string;
  readonly codeChallenge: string;
  readonly codeChallengeMethod: string;
  readonly expiresAtMs: number;
}

export async function storeAuthorizationCode(record: NewAuthorizationCode): Promise<void> {
  await db
    .insert(authorizationCodes)
    .values({
      codeHash: await hashOpaqueToken(record.code),
      clientId: record.clientId,
      userId: record.userId,
      username: record.username,
      redirectUri: record.redirectUri,
      scope: record.scope,
      nonce: record.nonce,
      codeChallenge: record.codeChallenge,
      codeChallengeMethod: record.codeChallengeMethod,
      issuedAt: new Date().toISOString(),
      expiresAt: new Date(record.expiresAtMs).toISOString(),
    })
    .run();
}

export async function consumeAuthorizationCode(
  code: string,
  clientId: string,
  redirectUri: string,
  nowMs = Date.now(),
) {
  const record = await db
    .delete(authorizationCodes)
    .where(
      and(
        eq(authorizationCodes.codeHash, await hashOpaqueToken(code)),
        eq(authorizationCodes.clientId, clientId),
        eq(authorizationCodes.redirectUri, redirectUri),
        gt(authorizationCodes.expiresAt, new Date(nowMs).toISOString()),
      ),
    )
    .returning()
    .get();

  if (!record) {
    return null;
  }

  return {
    clientId: record.clientId,
    userId: record.userId,
    username: record.username,
    redirectUri: record.redirectUri,
    scope: record.scope,
    nonce: record.nonce,
    codeChallenge: record.codeChallenge,
    codeChallengeMethod: record.codeChallengeMethod,
    issuedAtMs: Date.parse(record.issuedAt),
    expiresAtMs: Date.parse(record.expiresAt),
  };
}

export async function findAuthorizationCode(
  code: string,
  clientId: string,
  redirectUri: string,
  nowMs = Date.now(),
) {
  const record = await db
    .select()
    .from(authorizationCodes)
    .where(
      and(
        eq(authorizationCodes.codeHash, await hashOpaqueToken(code)),
        eq(authorizationCodes.clientId, clientId),
        eq(authorizationCodes.redirectUri, redirectUri),
        gt(authorizationCodes.expiresAt, new Date(nowMs).toISOString()),
      ),
    )
    .get();

  if (!record) {
    return null;
  }

  return {
    clientId: record.clientId,
    userId: record.userId,
    username: record.username,
    redirectUri: record.redirectUri,
    scope: record.scope,
    nonce: record.nonce,
    codeChallenge: record.codeChallenge,
    codeChallengeMethod: record.codeChallengeMethod,
    issuedAtMs: Date.parse(record.issuedAt),
    expiresAtMs: Date.parse(record.expiresAt),
  };
}

export async function createUiSession(
  sessionId: string,
  userId: string,
  username: string,
  expiresAtMs: number,
): Promise<void> {
  const now = new Date();
  await db
    .insert(uiSessions)
    .values({
      sessionHash: await hashOpaqueToken(sessionId),
      userId,
      username,
      issuedAt: now.toISOString(),
      expiresAt: new Date(expiresAtMs).toISOString(),
    })
    .run();
}

export async function getUiSession(sessionId: string, nowMs = Date.now()) {
  return db
    .select()
    .from(uiSessions)
    .where(
      and(
        eq(uiSessions.sessionHash, await hashOpaqueToken(sessionId)),
        gt(uiSessions.expiresAt, new Date(nowMs).toISOString()),
      ),
    )
    .get();
}

export async function deleteUiSession(sessionId: string): Promise<void> {
  await db
    .delete(uiSessions)
    .where(eq(uiSessions.sessionHash, await hashOpaqueToken(sessionId)))
    .run();
}

export async function revokeAccessToken(
  jti: string,
  issuedAtMs: number,
  expiresAtMs: number,
): Promise<void> {
  await db
    .insert(revokedAccessTokens)
    .values({
      jti,
      issuedAt: new Date(issuedAtMs).toISOString(),
      expiresAt: new Date(expiresAtMs).toISOString(),
    })
    .onConflictDoNothing()
    .run();
}

export async function isAccessTokenRevoked(jti: string, nowMs = Date.now()): Promise<boolean> {
  const row = await db
    .select({ jti: revokedAccessTokens.jti })
    .from(revokedAccessTokens)
    .where(
      and(
        eq(revokedAccessTokens.jti, jti),
        gt(revokedAccessTokens.expiresAt, new Date(nowMs).toISOString()),
      ),
    )
    .get();
  return row !== undefined;
}
