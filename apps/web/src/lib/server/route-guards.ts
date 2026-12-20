import { json } from "@sveltejs/kit";
import {
  authenticateSessionOrBearer,
  isAdmin,
  type AuthenticatedPrincipal,
} from "#server/auth-helpers";
import { ensureSeeded } from "#server/seed";

export type ApiGuardResult =
  | { readonly ok: true; readonly principal: AuthenticatedPrincipal }
  | { readonly ok: false; readonly response: Response };

export async function requireAuthJson(request: Request): Promise<ApiGuardResult> {
  await ensureSeeded();
  const principal = await authenticateSessionOrBearer(request);
  if (!principal) {
    return { ok: false, response: json({ error: "Unauthorized" }, { status: 401 }) };
  }
  return { ok: true, principal };
}

export async function requireAdminJson(request: Request): Promise<ApiGuardResult> {
  const guard = await requireAuthJson(request);
  if (!guard.ok) {
    return guard;
  }
  if (!isAdmin(guard.principal)) {
    return {
      ok: false,
      response: json({ error: "Forbidden: admin role required." }, { status: 403 }),
    };
  }
  return guard;
}
