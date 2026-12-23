import * as v from "valibot";
import type { RequestHandler } from "./$types";
import { ResetPasswordSchema } from "#schemas/password-reset.schema";
import { consumePasswordResetToken } from "#server/services/password-reset";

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

  const parsed = v.safeParse(ResetPasswordSchema, body);
  if (!parsed.success) {
    return Response.json(
      {
        error: "invalid_request",
        description: "Provide a valid reset token and a password of at least 8 characters.",
      },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const result = await consumePasswordResetToken(parsed.output.token, parsed.output.password);
  if (!result.ok) {
    return Response.json(
      { error: "invalid_token", description: result.error },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  return Response.json(
    { message: "Password updated. You can now sign in with your new password." },
    { status: 200, headers: { "cache-control": "no-store" } },
  );
};
