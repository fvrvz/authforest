import { error, type Cookies } from "@sveltejs/kit";
import { getUiSession } from "#server/auth-state";
import { getUserWithRolesById } from "#server/auth-helpers";

export async function getAdminSession(cookies: Cookies) {
  const sessionId = cookies.get("af_session");
  if (!sessionId) return null;
  const session = await getUiSession(sessionId);
  if (!session) return null;
  const found = await getUserWithRolesById(session.userId);
  return found?.roles.includes("admin") ? found.user : null;
}

export async function requireAdminSession(cookies: Cookies) {
  const admin = await getAdminSession(cookies);
  if (!admin) error(403, "Administrator access is required");
  return admin;
}
