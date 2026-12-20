import {
  authenticateOidcBearer,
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
    return { ok: false, response: Response.json({ error: "Unauthorized" }, { status: 401 }) };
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
      response: Response.json({ error: "Forbidden: admin role required." }, { status: 403 }),
    };
  }
  return guard;
}

export async function requireProfileWriteJson(request: Request): Promise<ApiGuardResult> {
  await ensureSeeded();
  const authenticated = await authenticateOidcBearer(request);
  if (!authenticated) {
    return {
      ok: false,
      response: Response.json(
        { error: "Unauthorized" },
        { status: 401, headers: { "cache-control": "no-store" } },
      ),
    };
  }
  if (!authenticated.scopes.has("profile:write")) {
    return {
      ok: false,
      response: Response.json(
        { error: "Insufficient scope", description: "The profile:write scope is required." },
        { status: 403, headers: { "cache-control": "no-store" } },
      ),
    };
  }
  return { ok: true, principal: authenticated.principal };
}
