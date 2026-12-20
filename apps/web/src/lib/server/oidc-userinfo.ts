import type { users } from "@schema";

type UserInfoUser = Pick<
  typeof users.$inferSelect,
  | "id"
  | "username"
  | "email"
  | "emailVerified"
  | "firstName"
  | "lastName"
  | "avatarUrl"
  | "updatedAt"
>;

export function buildUserInfoClaims(
  user: UserInfoUser,
  scopes: ReadonlySet<string>,
): Record<string, string | boolean | number> {
  const claims: Record<string, string | boolean | number> = { sub: user.id };

  if (scopes.has("profile")) {
    claims.name = `${user.firstName} ${user.lastName}`.trim() || user.username;
    if (user.firstName) {
      claims.given_name = user.firstName;
    }
    if (user.lastName) {
      claims.family_name = user.lastName;
    }
    claims.preferred_username = user.username;
    if (user.avatarUrl) {
      claims.picture = user.avatarUrl;
    }
    const updatedAtMs = Date.parse(user.updatedAt);
    if (Number.isFinite(updatedAtMs)) {
      claims.updated_at = Math.floor(updatedAtMs / 1000);
    }
  }

  if (scopes.has("email")) {
    claims.email = user.email;
    claims.email_verified = user.emailVerified;
  }

  return claims;
}
