import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "void/db";
import { passwordResetTokens, refreshTokens, uiSessions, users } from "@schema";
import { generateOpaqueToken, hashOpaqueToken, hashPassword } from "#server/crypto";

const RESET_TOKEN_LIFETIME_MS = 30 * 60 * 1000;

export type CreateResetResult =
  | { readonly created: true; readonly token: string; readonly userId: string; readonly email: string }
  | { readonly created: false };

export type ConsumeResetResult =
  | { readonly ok: true; readonly userId: string }
  | { readonly ok: false; readonly error: string };

export async function createPasswordResetToken(
  rawEmail: string,
  nowMs = Date.now(),
): Promise<CreateResetResult> {
  const email = rawEmail.trim().toLowerCase();
  const user = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.email, email))
    .get();

  if (!user) return { created: false };

  const token = generateOpaqueToken();
  const tokenHash = await hashOpaqueToken(token);
  const expiresAt = new Date(nowMs + RESET_TOKEN_LIFETIME_MS).toISOString();

  await db
    .insert(passwordResetTokens)
    .values({
      id: crypto.randomUUID(),
      userId: user.id,
      tokenHash,
      expiresAt,
      used: false,
    })
    .run();

  return { created: true, token, userId: user.id, email: user.email };
}

export async function consumePasswordResetToken(
  rawToken: string,
  newPassword: string,
  nowMs = Date.now(),
): Promise<ConsumeResetResult> {
  const tokenHash = await hashOpaqueToken(rawToken.trim());
  const nowIso = new Date(nowMs).toISOString();

  const claimed = await db
    .update(passwordResetTokens)
    .set({ used: true })
    .where(
      and(
        eq(passwordResetTokens.tokenHash, tokenHash),
        eq(passwordResetTokens.used, false),
        gt(passwordResetTokens.expiresAt, nowIso),
      ),
    )
    .returning({ userId: passwordResetTokens.userId })
    .get();

  if (!claimed) {
    return { ok: false, error: "This password reset link is invalid or has expired." };
  }

  const passwordHash = await hashPassword(newPassword);
  await db.batch([
    db
      .update(users)
      .set({
        passwordHash,
        updatedAt: nowIso,
        updatedBy: "password-reset",
      })
      .where(eq(users.id, claimed.userId)),
    db
      .update(refreshTokens)
      .set({ revokedAt: nowIso })
      .where(and(eq(refreshTokens.userId, claimed.userId), isNull(refreshTokens.revokedAt))),
    db.delete(uiSessions).where(eq(uiSessions.userId, claimed.userId)),
  ]);

  return { ok: true, userId: claimed.userId };
}
