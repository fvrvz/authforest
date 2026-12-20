import type { RequestHandler } from "@sveltejs/kit";
import { requireProfileWriteJson } from "#server/route-guards";
import { handleUserProfilePatch } from "#server/user-profile-api";

export const PATCH: RequestHandler = async ({ request }) => {
  const guard = await requireProfileWriteJson(request);
  if (!guard.ok) {
    return guard.response;
  }

  return handleUserProfilePatch(guard.principal.username, request);
};
