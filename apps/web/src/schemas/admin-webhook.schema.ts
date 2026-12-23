import * as v from "valibot";

export const WEBHOOK_EVENTS = [
  "user.created",
  "user.deleted",
  "session.revoked",
  "session.user_revoked",
  "session.client_revoked",
  "client.secret_rotated",
  "client.public_key_rotated",
  "group.role_added",
  "group.role_removed",
  "mfa.totp_enabled",
  "mfa.totp_disabled",
  "auth_policy.updated",
  "organization.updated",
] as const;

export const AdminCreateWebhookSchema = v.object({
  name: v.pipe(
    v.string(),
    v.trim(),
    v.minLength(2, "Name must be at least 2 characters."),
    v.maxLength(80, "Name must be 80 characters or fewer."),
  ),
  url: v.pipe(
    v.string(),
    v.trim(),
    v.url("Enter a valid HTTPS webhook URL."),
    v.maxLength(2048),
  ),
  events: v.pipe(
    v.string(),
    v.trim(),
    v.minLength(1, "Select at least one event."),
    v.maxLength(1024),
  ),
});

export const AdminWebhookIdSchema = v.object({
  webhookId: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(128)),
});

export type AdminCreateWebhookInput = v.InferOutput<typeof AdminCreateWebhookSchema>;
export type AdminWebhookIdInput = v.InferOutput<typeof AdminWebhookIdSchema>;
