import { SignJWT, jwtVerify } from "jose";
import type { Cookies } from "@sveltejs/kit";
import { env } from "void/env";

export const MFA_CHALLENGE_COOKIE = "af_mfa_pending";
const MFA_CHALLENGE_AUDIENCE = "authforest-mfa-challenge";
const MFA_CHALLENGE_SECONDS = 5 * 60;

function getSecretBytes(): Uint8Array {
  return new TextEncoder().encode(env.JWT_SECRET);
}

export async function setMfaChallengeCookie(
  cookies: Cookies,
  userId: string,
  issuer: string,
  path: string,
): Promise<void> {
  const token = await new SignJWT({ purpose: "mfa_pending" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(userId)
    .setIssuer(issuer)
    .setAudience(MFA_CHALLENGE_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${MFA_CHALLENGE_SECONDS}s`)
    .sign(getSecretBytes());

  cookies.set(MFA_CHALLENGE_COOKIE, token, {
    httpOnly: true,
    secure: !import.meta.env.DEV,
    sameSite: "lax",
    path,
    maxAge: MFA_CHALLENGE_SECONDS,
  });
}

export async function readMfaChallengeCookie(
  cookies: Cookies,
  issuer: string,
): Promise<string | null> {
  const token = cookies.get(MFA_CHALLENGE_COOKIE);
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecretBytes(), {
      algorithms: ["HS256"],
      issuer,
      audience: MFA_CHALLENGE_AUDIENCE,
      requiredClaims: ["sub", "exp", "iat", "purpose"],
    });
    if (payload.purpose !== "mfa_pending" || typeof payload.sub !== "string" || !payload.sub) {
      return null;
    }
    return payload.sub;
  } catch {
    return null;
  }
}

export function clearMfaChallengeCookie(cookies: Cookies, path: string): void {
  cookies.delete(MFA_CHALLENGE_COOKIE, { path });
}
