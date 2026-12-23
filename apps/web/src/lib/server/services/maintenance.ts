import { lte } from "drizzle-orm";
import { db } from "void/db";
import {
  authLoginRateLimits,
  authorizationCodes,
  clientAssertionJtis,
  oidcFederationStates,
  passkeyChallenges,
  passkeyEnrollments,
  passwordResetTokens,
  revokedAccessTokens,
  uiSessions,
} from "@schema";

export type CleanupResult = {
  readonly authorizationCodes: number;
  readonly revokedAccessTokens: number;
  readonly uiSessions: number;
  readonly passkeyEnrollments: number;
  readonly passkeyChallenges: number;
  readonly clientAssertionJtis: number;
  readonly authLoginRateLimits: number;
  readonly passwordResetTokens: number;
  readonly oidcFederationStates: number;
};

export async function cleanupExpiredAuthRecords(nowMs = Date.now()): Promise<CleanupResult> {
  const nowIso = new Date(nowMs).toISOString();
  const [
    codes,
    revoked,
    sessions,
    enrollments,
    challenges,
    assertions,
    rateLimits,
    resetTokens,
    federationStates,
  ] = await db.batch([
    db.delete(authorizationCodes).where(lte(authorizationCodes.expiresAt, nowIso)),
    db.delete(revokedAccessTokens).where(lte(revokedAccessTokens.expiresAt, nowIso)),
    db.delete(uiSessions).where(lte(uiSessions.expiresAt, nowIso)),
    db.delete(passkeyEnrollments).where(lte(passkeyEnrollments.expiresAt, nowMs)),
    db.delete(passkeyChallenges).where(lte(passkeyChallenges.expiresAt, nowMs)),
    db.delete(clientAssertionJtis).where(lte(clientAssertionJtis.expiresAt, nowMs)),
    db.delete(authLoginRateLimits).where(lte(authLoginRateLimits.expiresAt, nowMs)),
    db.delete(passwordResetTokens).where(lte(passwordResetTokens.expiresAt, nowIso)),
    db.delete(oidcFederationStates).where(lte(oidcFederationStates.expiresAt, nowIso)),
  ]);

  return {
    authorizationCodes: codes.meta.changes ?? 0,
    revokedAccessTokens: revoked.meta.changes ?? 0,
    uiSessions: sessions.meta.changes ?? 0,
    passkeyEnrollments: enrollments.meta.changes ?? 0,
    passkeyChallenges: challenges.meta.changes ?? 0,
    clientAssertionJtis: assertions.meta.changes ?? 0,
    authLoginRateLimits: rateLimits.meta.changes ?? 0,
    passwordResetTokens: resetTokens.meta.changes ?? 0,
    oidcFederationStates: federationStates.meta.changes ?? 0,
  };
}
