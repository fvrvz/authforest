import { eq } from "drizzle-orm";
import { db } from "void/db";
import { userTotpCredentials } from "@schema";
import { constantTimeEqualStrings, hashOpaqueToken } from "#server/crypto";
import { decryptSecret, encryptSecret } from "#server/secret-box";
import {
  buildOtpAuthUri,
  generateRecoveryCodes,
  generateTotpSecret,
  normalizeRecoveryCode,
  verifyTotpCode,
} from "#server/totp";

export interface TotpStatus {
  enrolled: boolean;
  enabled: boolean;
  remainingRecoveryCodes: number;
}

export async function getTotpStatus(userId: string): Promise<TotpStatus> {
  const row = await db
    .select({
      enabled: userTotpCredentials.enabled,
      recoveryCodeHashesJson: userTotpCredentials.recoveryCodeHashesJson,
    })
    .from(userTotpCredentials)
    .where(eq(userTotpCredentials.userId, userId))
    .get();
  if (!row) {
    return { enrolled: false, enabled: false, remainingRecoveryCodes: 0 };
  }
  let hashes: unknown = [];
  try {
    hashes = JSON.parse(row.recoveryCodeHashesJson);
  } catch {
    hashes = [];
  }
  return {
    enrolled: true,
    enabled: row.enabled,
    remainingRecoveryCodes: Array.isArray(hashes) ? hashes.length : 0,
  };
}

export async function beginTotpEnrollment(params: {
  userId: string;
  accountName: string;
  issuer?: string;
}): Promise<{ secret: string; otpauthUri: string }> {
  const secret = generateTotpSecret();
  const secretEncrypted = await encryptSecret(secret);
  const nowIso = new Date().toISOString();

  await db
    .insert(userTotpCredentials)
    .values({
      userId: params.userId,
      secretEncrypted,
      enabled: false,
      recoveryCodeHashesJson: "[]",
      lastUsedStep: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .onConflictDoUpdate({
      target: userTotpCredentials.userId,
      set: {
        secretEncrypted,
        enabled: false,
        recoveryCodeHashesJson: "[]",
        lastUsedStep: null,
        updatedAt: nowIso,
      },
    })
    .run();

  return {
    secret,
    otpauthUri: buildOtpAuthUri({
      issuer: params.issuer ?? "AuthForest",
      accountName: params.accountName,
      secret,
    }),
  };
}

export async function confirmTotpEnrollment(
  userId: string,
  code: string,
): Promise<{ ok: true; recoveryCodes: string[] } | { ok: false; error: string }> {
  const row = await db
    .select()
    .from(userTotpCredentials)
    .where(eq(userTotpCredentials.userId, userId))
    .get();
  if (!row) {
    return { ok: false, error: "Start TOTP setup before confirming a code." };
  }

  const secret = await decryptSecret(row.secretEncrypted);
  const check = await verifyTotpCode(secret, code);
  if (!check.valid) {
    return { ok: false, error: "Invalid 6-digit verification code." };
  }

  const recoveryCodes = generateRecoveryCodes();
  const recoveryCodeHashes = await Promise.all(
    recoveryCodes.map((item) => hashOpaqueToken(normalizeRecoveryCode(item))),
  );

  await db
    .update(userTotpCredentials)
    .set({
      enabled: true,
      recoveryCodeHashesJson: JSON.stringify(recoveryCodeHashes),
      lastUsedStep: check.step,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(userTotpCredentials.userId, userId))
    .run();

  return { ok: true, recoveryCodes };
}

export async function verifyUserTotpOrRecovery(
  userId: string,
  code: string,
): Promise<{ valid: true; usedRecoveryCode: boolean } | { valid: false }> {
  const row = await db
    .select()
    .from(userTotpCredentials)
    .where(eq(userTotpCredentials.userId, userId))
    .get();
  if (!row || !row.enabled) {
    return { valid: false };
  }

  const trimmed = code.trim();
  if (/^\d{6}$/.test(trimmed.replace(/\s+/g, ""))) {
    const secret = await decryptSecret(row.secretEncrypted);
    const check = await verifyTotpCode(secret, trimmed, { lastUsedStep: row.lastUsedStep });
    if (!check.valid) return { valid: false };
    await db
      .update(userTotpCredentials)
      .set({ lastUsedStep: check.step, updatedAt: new Date().toISOString() })
      .where(eq(userTotpCredentials.userId, userId))
      .run();
    return { valid: true, usedRecoveryCode: false };
  }

  const normalized = normalizeRecoveryCode(trimmed);
  if (!/^[A-Z2-7]{8}$/.test(normalized)) {
    return { valid: false };
  }
  const candidateHash = await hashOpaqueToken(normalized);
  let storedHashes: string[] = [];
  try {
    const parsed: unknown = JSON.parse(row.recoveryCodeHashesJson);
    if (Array.isArray(parsed)) {
      storedHashes = parsed.filter((item): item is string => typeof item === "string");
    }
  } catch {
    return { valid: false };
  }

  const matchIndex = storedHashes.findIndex((hash) =>
    constantTimeEqualStrings(candidateHash, hash),
  );
  if (matchIndex === -1) return { valid: false };

  const remaining = storedHashes.filter((_, index) => index !== matchIndex);
  await db
    .update(userTotpCredentials)
    .set({
      recoveryCodeHashesJson: JSON.stringify(remaining),
      updatedAt: new Date().toISOString(),
    })
    .where(eq(userTotpCredentials.userId, userId))
    .run();
  return { valid: true, usedRecoveryCode: true };
}

export async function disableTotp(userId: string): Promise<void> {
  await db.delete(userTotpCredentials).where(eq(userTotpCredentials.userId, userId)).run();
}
