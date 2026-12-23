import { eq } from "drizzle-orm";
import { error, fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { db } from "void/db";
import {
  organizationAuthPolicies,
  organizationMembershipRoles,
  organizationMemberships,
  organizationRoles,
  organizations,
} from "@schema";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  getAdminOrganizationSession,
  getAdminSession,
  setActiveOrganizationCookie,
} from "#server/admin-session";
import { AdminCreateOrganizationSchema } from "#schemas/admin-organization.schema";
import { recordAuditEvent } from "#server/services/audit-log";
import type { Actions, PageServerLoad } from "./$types";

const createOrganizationAdapter = valibot(AdminCreateOrganizationSchema);

function headers(setHeaders: (headers: Record<string, string>) => void) {
  setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
}

export const load: PageServerLoad = async ({ request, cookies, setHeaders }) => {
  if (request.method === "GET") headers(setHeaders);
  const identity = await getAdminSession(cookies);
  if (!identity) redirect(303, "/admin/login");
  if (!identity.isPlatformAdmin) error(403, "Platform administrator access is required");

  const organization = await getAdminOrganizationSession(
    cookies,
    cookies.get(ACTIVE_ORGANIZATION_COOKIE) ?? "",
  );
  if (!organization) redirect(303, "/admin");

  return {
    organization: organization.organization,
    form: await superValidate(createOrganizationAdapter),
  };
};

export const actions: Actions = {
  create: async ({ request, cookies, setHeaders }) => {
    headers(setHeaders);
    const identity = await getAdminSession(cookies);
    if (!identity) redirect(303, "/admin/login");
    if (!identity.isPlatformAdmin) error(403, "Platform administrator access is required");

    const form = await superValidate(request, createOrganizationAdapter);
    if (!form.valid) return fail(400, { form });

    const { name, slug } = form.data;
    const existing = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.slug, slug))
      .get();
    if (existing) return message(form, "That organization URL is already in use.", { status: 409 });

    const organizationId = crypto.randomUUID();
    const membershipId = crypto.randomUUID();
    const adminRoleId = crypto.randomUUID();
    const userRoleId = crypto.randomUUID();
    await db.batch([
      db.insert(organizations).values({ id: organizationId, name, slug }),
      db.insert(organizationRoles).values({
        id: adminRoleId,
        organizationId,
        name: "admin",
        description: "Organization administrator",
        isSystem: true,
      }),
      db.insert(organizationRoles).values({
        id: userRoleId,
        organizationId,
        name: "user",
        description: "Organization member",
        isSystem: true,
      }),
      db.insert(organizationMemberships).values({
        id: membershipId,
        organizationId,
        userId: identity.user.id,
        createdBy: identity.user.id,
        joinedAt: new Date().toISOString(),
      }),
      db.insert(organizationMembershipRoles).values({
        organizationId,
        membershipId,
        roleId: adminRoleId,
      }),
      db.insert(organizationAuthPolicies).values({
        organizationId,
        updatedBy: identity.user.id,
      }),
    ]);

    await recordAuditEvent({
      organizationId,
      actorId: identity.user.id,
      action: "organization.created",
      resourceType: "organization",
      resourceId: organizationId,
      metadata: { name, slug },
    });
    setActiveOrganizationCookie(cookies, slug);
    redirect(303, "/admin/overview");
  },
};
