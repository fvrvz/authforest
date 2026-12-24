import * as v from "valibot";

export const DEFAULT_SESSION_LIFETIME_SECONDS = 2 * 60 * 60; // 2 hours fallback
export const MIN_SESSION_LIFETIME_SECONDS = 5 * 60; // 5 minutes
export const MAX_SESSION_LIFETIME_SECONDS = 30 * 24 * 60 * 60; // 30 days

export const SESSION_LIFETIME_UNITS = ["minutes", "hours", "days"] as const;
export type SessionLifetimeUnit = (typeof SESSION_LIFETIME_UNITS)[number];

export function clampSessionLifetimeSeconds(seconds: number | null | undefined): number {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) {
    return DEFAULT_SESSION_LIFETIME_SECONDS;
  }
  return Math.max(
    MIN_SESSION_LIFETIME_SECONDS,
    Math.min(Math.round(seconds), MAX_SESSION_LIFETIME_SECONDS),
  );
}

export function toSessionLifetimeSeconds(value: number, unit: SessionLifetimeUnit): number {
  if (unit === "minutes") {
    return value * 60;
  }
  if (unit === "days") {
    return value * 24 * 60 * 60;
  }
  return value * 60 * 60;
}

export function splitSessionLifetimeSeconds(seconds: number): {
  value: number;
  unit: SessionLifetimeUnit;
} {
  const safe = clampSessionLifetimeSeconds(seconds);
  if (safe % (24 * 60 * 60) === 0) {
    return { value: safe / (24 * 60 * 60), unit: "days" };
  }
  if (safe % (60 * 60) === 0) {
    return { value: safe / (60 * 60), unit: "hours" };
  }
  return { value: Math.max(5, Math.round(safe / 60)), unit: "minutes" };
}

export const AdminAuthPolicySchema = v.pipe(
  v.object({
    passwordAllowed: v.optional(v.boolean(), false),
    passkeyAllowed: v.optional(v.boolean(), false),
    requireVerifiedEmail: v.optional(v.boolean(), false),
    requireMfa: v.optional(v.boolean(), false),
    sessionLifetimeValue: v.optional(
      v.pipe(
        v.number("Enter a valid session duration."),
        v.integer("Session duration must be a whole number."),
        v.minValue(1, "Session duration must be at least 1."),
        v.maxValue(43_200, "Session duration is too large."),
      ),
      2,
    ),
    sessionLifetimeUnit: v.optional(v.picklist(SESSION_LIFETIME_UNITS), "hours"),
  }),
  v.check((input) => {
    const total = toSessionLifetimeSeconds(input.sessionLifetimeValue, input.sessionLifetimeUnit);
    return total >= MIN_SESSION_LIFETIME_SECONDS && total <= MAX_SESSION_LIFETIME_SECONDS;
  }, "Session lifetime must be between 5 minutes and 30 days."),
);
