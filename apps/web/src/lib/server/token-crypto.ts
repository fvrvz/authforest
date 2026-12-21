import { constantTimeEqual, fromBase64Url, toBase64Url } from "./crypto-encoding";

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
