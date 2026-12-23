import { fail } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { ResetPasswordSchema } from "#schemas/password-reset.schema";
import { consumePasswordResetToken } from "#server/services/password-reset";
import type { Actions, PageServerLoad } from "./$types";

const resetAdapter = valibot(ResetPasswordSchema);

export const load: PageServerLoad = async ({ url, setHeaders }) => {
  setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
  const form = await superValidate(resetAdapter, { id: "reset-password" });
  const token = url.searchParams.get("token")?.trim() ?? "";
  if (token) form.data.token = token;
  return { form };
};

export const actions: Actions = {
  default: async ({ request, setHeaders }) => {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
    const form = await superValidate(request, resetAdapter);
    if (!form.valid) {
      form.data.password = "";
      return fail(400, { form });
    }
    const result = await consumePasswordResetToken(form.data.token, form.data.password);
    form.data.password = "";
    if (!result.ok) {
      return message(form, result.error, { status: 400 });
    }
    form.data.token = "";
    return message(form, "Password updated. You can now sign in with your new password.");
  },
};
