import { error, redirect } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { createUiSession } from "#server/auth-state";
import { generateOpaqueToken } from "#server/crypto";
import { completeFederationCallback } from "#server/services/oidc-federation";

const DEFAULT_SESSION_SECONDS = 12 * 60 * 60;

export const GET: RequestHandler = async ({ url, cookies }) => {
  const code = url.searchParams.get("code")?.trim();
  const state = url.searchParams.get("state")?.trim();
  const upstreamError = url.searchParams.get("error")?.trim();

  if (upstreamError) {
    error(400, "External identity provider sign-in was cancelled or rejected.");
  }
  if (!code || !state) {
    error(400, "Missing authorization code or state.");
  }

  const result = await completeFederationCallback({
    code,
    state,
    origin: url.origin,
  });
  if (!result.ok) {
    error(result.status, result.error);
  }

  const sessionId = generateOpaqueToken();
  await createUiSession(
    sessionId,
    result.userId,
    result.username,
    Date.now() + DEFAULT_SESSION_SECONDS * 1000,
  );
  cookies.set("af_session", sessionId, {
    httpOnly: true,
    secure: !import.meta.env.DEV,
    sameSite: "lax",
    path: "/",
    maxAge: DEFAULT_SESSION_SECONDS,
  });

  redirect(303, result.returnTo);
};
