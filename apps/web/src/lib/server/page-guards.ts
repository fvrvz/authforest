import { redirect, type RequestEvent } from "@sveltejs/kit";
import {
  authenticateSessionOrBearer,
  isAdmin,
  type AuthenticatedPrincipal,
} from "#server/auth-helpers";
import { ensureSeeded } from "#server/seed";

export async function getOptionalUiPrincipal(
  event: RequestEvent,
): Promise<AuthenticatedPrincipal | null> {
  await ensureSeeded();
  return authenticateSessionOrBearer(event.request);
}

export async function requireUiPrincipal(event: RequestEvent): Promise<AuthenticatedPrincipal> {
  const principal = await getOptionalUiPrincipal(event);
  if (!principal) {
    redirect(302, "/login");
  }
  return principal;
}

export async function requireAdminUiPrincipal(event: RequestEvent): Promise<AuthenticatedPrincipal> {
  const principal = await requireUiPrincipal(event);
  if (!isAdmin(principal)) {
    redirect(302, "/dashboard");
  }
  return principal;
}
