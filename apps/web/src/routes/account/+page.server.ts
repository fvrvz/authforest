import { eq } from "drizzle-orm";
import { fail, redirect, type Cookies } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import * as v from "valibot";
import { db } from "void/db";
import { users } from "@schema";
import { getUiSession } from "#server/auth-state";
import {
  beginTotpEnrollment,
  confirmTotpEnrollment,
  disableTotp,
  getTotpStatus,
} from "#server/services/totp";
import { TotpConfirmSchema } from "#schemas/admin-organization-settings.schema";
import type { Actions, PageServerLoad } from "./$types";

const AccountProfileSchema = v.object({
  firstName: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(80)), ""),
  lastName: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(80)), ""),
});

const profileAdapter = valibot(AccountProfileSchema);
const totpConfirmAdapter = valibot(TotpConfirmSchema);

async function requireSessionUser(cookies: Cookies) {
  const sessionId = cookies.get("af_session");
  if (!sessionId) return null;
  const session = await getUiSession(sessionId);
  if (!session) return null;
  const user = await db
    .select({
      id: users.id,
      username: users.username,
      email: users.email,
      emailVerified: users.emailVerified,
      firstName: users.firstName,
      lastName: users.lastName,
    })
    .from(users)
    .where(eq(users.id, session.userId))
    .get();
  return user ?? null;
}

export const load: PageServerLoad = async ({ request, cookies, setHeaders }) => {
  if (request.method === "GET") {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
  }
  const user = await requireSessionUser(cookies);
  if (!user) redirect(303, "/admin/login");

  const [profileForm, totpConfirmForm, totpStatus] = await Promise.all([
    superValidate(profileAdapter, { id: "account-profile" }),
    superValidate(totpConfirmAdapter, { id: "account-totp-confirm" }),
    getTotpStatus(user.id),
  ]);
  profileForm.data.firstName = user.firstName;
  profileForm.data.lastName = user.lastName;

  return {
    user,
    totpStatus,
    profileForm,
    totpConfirmForm,
  };
};

export const actions: Actions = {
  updateProfile: async ({ request, cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const user = await requireSessionUser(cookies);
    if (!user) redirect(303, "/admin/login");

    const form = await superValidate(request, profileAdapter);
    if (!form.valid) return fail(400, { form });

    await db
      .update(users)
      .set({
        firstName: form.data.firstName,
        lastName: form.data.lastName,
        updatedAt: new Date().toISOString(),
        updatedBy: user.id,
      })
      .where(eq(users.id, user.id))
      .run();

    return message(form, "Profile updated.");
  },

  beginTotp: async ({ cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const user = await requireSessionUser(cookies);
    if (!user) redirect(303, "/admin/login");
    const setup = await beginTotpEnrollment({
      userId: user.id,
      accountName: user.email || user.username,
      issuer: "AuthForest",
    });
    return { totpSetup: setup };
  },

  confirmTotp: async ({ request, cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const user = await requireSessionUser(cookies);
    if (!user) redirect(303, "/admin/login");

    const form = await superValidate(request, totpConfirmAdapter);
    if (!form.valid) return fail(400, { form });

    const result = await confirmTotpEnrollment(user.id, form.data.code);
    if (!result.ok) {
      return message(form, result.error, { status: 400 });
    }
    return {
      form: { ...form, message: "Authenticator app enabled. Save your recovery codes now." },
      recoveryCodes: result.recoveryCodes,
    };
  },

  disableTotp: async ({ cookies, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const user = await requireSessionUser(cookies);
    if (!user) redirect(303, "/admin/login");
    await disableTotp(user.id);
    return { totpDisabled: true };
  },
};
