import { redirect } from "@sveltejs/kit";
import { deleteUiSession } from "#server/auth-state";
import type { RequestHandler } from "./$types";

export const POST: RequestHandler = async ({ cookies, setHeaders }) => {
  setHeaders({ "cache-control": "no-store" });
  const sessionId = cookies.get("af_session");
  if (sessionId) await deleteUiSession(sessionId);
  cookies.delete("af_session", { path: "/" });
  redirect(303, "/admin/login");
};
