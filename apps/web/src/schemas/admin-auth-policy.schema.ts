import * as v from "valibot";

export const AdminAuthPolicySchema = v.object({
  passwordAllowed: v.optional(v.boolean(), false),
  passkeyAllowed: v.optional(v.boolean(), false),
  requireVerifiedEmail: v.optional(v.boolean(), false),
});
