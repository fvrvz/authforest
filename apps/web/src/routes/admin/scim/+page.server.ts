import { fail, redirect } from "@sveltejs/kit";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  getAdminOrganizationSession,
  getAdminSession,
  requireOrganizationAdminSession,
} from "#server/admin-session";
import { recordAuditEvent } from "#server/services/audit-log";
import {
  createOrganizationScimToken,
  listOrganizationScimTokens,
  revokeOrganizationScimToken,
} from "#server/services/scim-auth";
import type { Actions, PageServerLoad } from "./$types";

function setNoStoreHeaders(setHeaders: (headers: Record<string, string>) => void) {
  setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
}

export const load: PageServerLoad = async ({ request, url, cookies, setHeaders }) => {
  if (request.method === "GET") setNoStoreHeaders(setHeaders);
  const identity = await getAdminSession(cookies);
  if (!identity) redirect(303, "/admin/login");
  const admin = await getAdminOrganizationSession(
    cookies,
    cookies.get(ACTIVE_ORGANIZATION_COOKIE) ?? "",
  );
  if (!admin) redirect(303, "/admin");

  const tokens = await listOrganizationScimTokens(admin.organization.id);
  return {
    organization: admin.organization,
    tokens,
    scimBaseUrl: `${url.origin}/scim/v2`,
  };
};

export const actions: Actions = {
  create: async ({ request, cookies, setHeaders }) => {
    setNoStoreHeaders(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const data = await request.formData();
    const name = String(data.get("name") ?? "").trim();
    if (name.length < 2 || name.length > 80) {
      return fail(400, { error: "Token name must be between 2 and 80 characters." });
    }
    const created = await createOrganizationScimToken(admin.organization.id, name);
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "scim_token.created",
      resourceType: "scim_token",
      resourceId: created.id,
      metadata: { name, prefix: created.prefix },
    });
    return { createdToken: created.rawToken, message: "SCIM token created. Copy it now — it will not be shown again." };
  },

  revoke: async ({ request, cookies, setHeaders }) => {
    setNoStoreHeaders(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const data = await request.formData();
    const tokenId = String(data.get("tokenId") ?? "").trim();
    if (!tokenId) return fail(400, { error: "Token ID is required." });
    const ok = await revokeOrganizationScimToken(admin.organization.id, tokenId);
    if (!ok) return fail(404, { error: "Active SCIM token not found." });
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "scim_token.revoked",
      resourceType: "scim_token",
      resourceId: tokenId,
    });
    return { message: "SCIM token revoked." };
  },
};
