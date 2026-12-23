import { env } from "void/env";

export type EmailSendResult =
  | { readonly sent: true }
  | { readonly sent: false; readonly reason: "not_configured" | "provider_error" };

function readOptionalEnv(name: string): string | undefined {
  const record = env as Record<string, string | undefined>;
  const value = record[name]?.trim();
  return value && value.length > 0 ? value : undefined;
}

export async function sendPasswordResetEmail(params: {
  to: string;
  resetUrl: string;
}): Promise<EmailSendResult> {
  const apiKey = readOptionalEnv("EMAIL_API_KEY");
  const from = readOptionalEnv("EMAIL_FROM");
  if (!apiKey || !from) {
    console.info(
      JSON.stringify({ event: "email.skipped", template: "password_reset", reason: "not_configured" }),
    );
    return { sent: false, reason: "not_configured" };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: "Reset your AuthForest password",
        text: [
          "We received a request to reset your AuthForest password.",
          "",
          `Reset link (expires in 30 minutes): ${params.resetUrl}`,
          "",
          "If you did not request this, you can safely ignore this email.",
        ].join("\n"),
      }),
    });

    if (!response.ok) {
      console.warn(
        JSON.stringify({
          event: "email.failed",
          template: "password_reset",
          status: response.status,
        }),
      );
      return { sent: false, reason: "provider_error" };
    }
    return { sent: true };
  } catch {
    console.warn(
      JSON.stringify({ event: "email.failed", template: "password_reset", reason: "network_error" }),
    );
    return { sent: false, reason: "provider_error" };
  }
}

export async function sendInviteEmail(params: {
  to: string;
  organizationName: string;
  enrollmentUrl: string;
}): Promise<EmailSendResult> {
  const apiKey = readOptionalEnv("EMAIL_API_KEY");
  const from = readOptionalEnv("EMAIL_FROM");
  if (!apiKey || !from) {
    console.info(
      JSON.stringify({ event: "email.skipped", template: "user_invite", reason: "not_configured" }),
    );
    return { sent: false, reason: "not_configured" };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: `Set up your ${params.organizationName} account on AuthForest`,
        text: [
          `You have been invited to ${params.organizationName} on AuthForest.`,
          "",
          `Activate your account and register a passkey (link expires in 72 hours): ${params.enrollmentUrl}`,
          "",
          "If you were not expecting this invitation, you can ignore this email.",
        ].join("\n"),
      }),
    });

    if (!response.ok) {
      console.warn(
        JSON.stringify({
          event: "email.failed",
          template: "user_invite",
          status: response.status,
        }),
      );
      return { sent: false, reason: "provider_error" };
    }
    return { sent: true };
  } catch {
    console.warn(
      JSON.stringify({ event: "email.failed", template: "user_invite", reason: "network_error" }),
    );
    return { sent: false, reason: "provider_error" };
  }
}
