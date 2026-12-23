import * as v from "valibot";
import type { RequestHandler } from "./$types";
import { RequestPasswordResetSchema } from "#schemas/password-reset.schema";
import { resolveIssuer } from "#server/auth-helpers";
import { sendPasswordResetEmail } from "#server/services/email";
import { createPasswordResetToken } from "#server/services/password-reset";

const GENERIC_MESSAGE =
  "If an account exists for that email address, a password reset link has been sent.";

export const POST: RequestHandler = async ({ request }) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "invalid_request", description: "Request body must be valid JSON." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const parsed = v.safeParse(RequestPasswordResetSchema, body);
  if (!parsed.success) {
    return Response.json(
      { error: "invalid_request", description: "Enter a valid email address." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const result = await createPasswordResetToken(parsed.output.email);
  if (result.created) {
    const issuer = resolveIssuer(request.url);
    const resetUrl = `${issuer}/reset-password?token=${encodeURIComponent(result.token)}`;
    await sendPasswordResetEmail({ to: result.email, resetUrl });
  }
  return Response.json(
    { message: GENERIC_MESSAGE },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
};
