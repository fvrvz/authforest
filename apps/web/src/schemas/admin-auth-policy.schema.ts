import * as v from "valibot";

export const AdminAuthPolicySchema = v.object({
  passwordAllowed: v.optional(v.boolean(), false),
  passkeyAllowed: v.optional(v.boolean(), false),
  requireVerifiedEmail: v.optional(v.boolean(), false),
  requireMfa: v.optional(v.boolean(), false),
  sessionLifetimeHours: v.optional(
    v.pipe(
      v.number("Enter a valid number of hours."),
      v.integer("Session lifetime must be a whole number of hours."),
      v.minValue(1, "Session lifetime must be at least 1 hour."),
      v.maxValue(720, "Session lifetime cannot exceed 720 hours (30 days)."),
    ),
    12,
  ),
});
