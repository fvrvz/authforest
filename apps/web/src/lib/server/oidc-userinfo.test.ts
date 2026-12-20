import { describe, expect, it } from "vite-plus/test";
import { buildUserInfoClaims } from "#server/oidc-userinfo";

const user = {
  id: "user-1",
  username: "ada",
  email: "ada@example.test",
  emailVerified: false,
  firstName: "Ada",
  lastName: "Lovelace",
  avatarUrl: "https://images.example.test/ada.png",
  updatedAt: "2026-12-20T00:00:00.000Z",
};

describe("OIDC UserInfo claims", () => {
  it("returns profile and email claims only when their scopes were granted", () => {
    expect(buildUserInfoClaims(user, new Set(["openid", "profile", "email"]))).toEqual({
      sub: "user-1",
      name: "Ada Lovelace",
      given_name: "Ada",
      family_name: "Lovelace",
      preferred_username: "ada",
      picture: "https://images.example.test/ada.png",
      updated_at: 1_797_724_800,
      email: "ada@example.test",
      email_verified: false,
    });
  });

  it("always returns sub and does not expose ungranted profile or email claims", () => {
    expect(buildUserInfoClaims(user, new Set(["openid"]))).toEqual({ sub: "user-1" });
  });
});
