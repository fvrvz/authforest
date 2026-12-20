import type { RequestHandler } from "@sveltejs/kit";
import { isAdmin } from "#server/auth-helpers";
import { requireAuthJson } from "#server/route-guards";
import { handleUserProfilePatch } from "#server/user-profile-api";

export const PATCH: RequestHandler = async ({ params, request }) => {
  const guard = await requireAuthJson(request);
  if (!guard.ok) {
    return guard.response;
  }

  const username = params.userId;
  if (!username) {
    return Response.json({ error: "User not found" }, { status: 404 });
  }

  if (guard.principal.username !== username && !isAdmin(guard.principal)) {
    return Response.json(
      { error: "Forbidden", description: "Users may update only their own profile." },
      { status: 403 },
    );
  }

  return handleUserProfilePatch(username, request);
};
