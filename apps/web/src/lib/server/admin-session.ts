import { and, eq, inArray, sql } from "drizzle-orm";
import { error, type Cookies } from "@sveltejs/kit";
import { db } from "void/db";
import {
  organizationMembershipRoles,
  organizationMemberships,
  organizationRoles,
  organizations,
  users,
} from "@schema";
import { getUiSession } from "#server/auth-state";

const organizationAdminRoles = ["admin"] as const;
export const ACTIVE_ORGANIZATION_COOKIE = "af_organization";

export type AdminIdentity = {
  readonly user: typeof users.$inferSelect;
  readonly isPlatformAdmin: boolean;
};

export type AdminOrganization = Pick<
  typeof organizations.$inferSelect,
  "id" | "slug" | "name" | "status"
>;

export type AdminOrganizationContext = AdminIdentity & {
  readonly organization: AdminOrganization;
  readonly membershipId: string | null;
};

export async function getAdminIdentityForUser(userId: string): Promise<AdminIdentity | null> {
  const identity = await db
    .select({
      user: users,
      isPlatformAdmin: sql<number>`EXISTS (
        SELECT 1 FROM platform_admins WHERE platform_admins.user_id = users.id
      )`,
      isOrganizationAdmin: sql<number>`EXISTS (
        SELECT 1
        FROM organization_memberships
        INNER JOIN organization_membership_roles
          ON organization_membership_roles.membership_id = organization_memberships.id
          AND organization_membership_roles.organization_id = organization_memberships.organization_id
        INNER JOIN organization_roles
          ON organization_roles.id = organization_membership_roles.role_id
          AND organization_roles.organization_id = organization_membership_roles.organization_id
        INNER JOIN organizations
          ON organizations.id = organization_memberships.organization_id
        WHERE organization_memberships.user_id = users.id
          AND organization_memberships.status = 'active'
          AND organizations.status = 'active'
          AND organization_roles.name = 'admin'
      )`,
    })
    .from(users)
    .where(eq(users.id, userId))
    .get();
  if (!identity || (!identity.isPlatformAdmin && !identity.isOrganizationAdmin)) return null;
  return { user: identity.user, isPlatformAdmin: identity.isPlatformAdmin === 1 };
}

export async function getAdminSession(cookies: Cookies): Promise<AdminIdentity | null> {
  const sessionId = cookies.get("af_session");
  if (!sessionId) return null;
  const session = await getUiSession(sessionId);
  if (!session) return null;
  return getAdminIdentityForUser(session.userId);
}

export async function getAdminOrganizations(identity: AdminIdentity): Promise<AdminOrganization[]> {
  if (identity.isPlatformAdmin) {
    return db
      .select({
        id: organizations.id,
        slug: organizations.slug,
        name: organizations.name,
        status: organizations.status,
      })
      .from(organizations)
      .where(eq(organizations.status, "active"))
      .orderBy(organizations.name);
  }

  return db
    .selectDistinct({
      id: organizations.id,
      slug: organizations.slug,
      name: organizations.name,
      status: organizations.status,
    })
    .from(organizationMemberships)
    .innerJoin(
      organizationMembershipRoles,
      and(
        eq(organizationMembershipRoles.membershipId, organizationMemberships.id),
        eq(organizationMembershipRoles.organizationId, organizationMemberships.organizationId),
      ),
    )
    .innerJoin(
      organizationRoles,
      and(
        eq(organizationRoles.id, organizationMembershipRoles.roleId),
        eq(organizationRoles.organizationId, organizationMembershipRoles.organizationId),
      ),
    )
    .innerJoin(organizations, eq(organizations.id, organizationMemberships.organizationId))
    .where(
      and(
        eq(organizationMemberships.userId, identity.user.id),
        eq(organizationMemberships.status, "active"),
        eq(organizations.status, "active"),
        inArray(organizationRoles.name, organizationAdminRoles),
      ),
    )
    .orderBy(organizations.name);
}

export async function getAdminOrganizationSession(
  cookies: Cookies,
  organizationSlug: string,
): Promise<AdminOrganizationContext | null> {
  const identity = await getAdminSession(cookies);
  if (!identity) return null;

  if (identity.isPlatformAdmin) {
    const organization = await db
      .select({
        id: organizations.id,
        slug: organizations.slug,
        name: organizations.name,
        status: organizations.status,
      })
      .from(organizations)
      .where(and(eq(organizations.slug, organizationSlug), eq(organizations.status, "active")))
      .get();
    return organization ? { ...identity, organization, membershipId: null } : null;
  }

  const context = await db
    .select({
      id: organizations.id,
      slug: organizations.slug,
      name: organizations.name,
      status: organizations.status,
      membershipId: organizationMemberships.id,
    })
    .from(organizations)
    .innerJoin(
      organizationMemberships,
      and(
        eq(organizationMemberships.organizationId, organizations.id),
        eq(organizationMemberships.userId, identity.user.id),
        eq(organizationMemberships.status, "active"),
      ),
    )
    .innerJoin(
      organizationMembershipRoles,
      and(
        eq(organizationMembershipRoles.membershipId, organizationMemberships.id),
        eq(organizationMembershipRoles.organizationId, organizationMemberships.organizationId),
      ),
    )
    .innerJoin(
      organizationRoles,
      and(
        eq(organizationRoles.id, organizationMembershipRoles.roleId),
        eq(organizationRoles.organizationId, organizationMembershipRoles.organizationId),
      ),
    )
    .where(
      and(
        eq(organizations.slug, organizationSlug),
        eq(organizations.status, "active"),
        inArray(organizationRoles.name, organizationAdminRoles),
      ),
    )
    .get();
  if (!context) return null;
  const { membershipId, ...organization } = context;
  return { ...identity, organization, membershipId };
}

export async function requireOrganizationAdminSession(
  cookies: Cookies,
  organizationSlug = cookies.get(ACTIVE_ORGANIZATION_COOKIE),
): Promise<AdminOrganizationContext> {
  if (!organizationSlug) error(403, "Select an organization before continuing");
  const context = await getAdminOrganizationSession(cookies, organizationSlug);
  if (!context) error(403, "Organization administrator access is required");
  return context;
}

export function setActiveOrganizationCookie(cookies: Cookies, organizationSlug: string): void {
  cookies.set(ACTIVE_ORGANIZATION_COOKIE, organizationSlug, {
    httpOnly: true,
    secure: !import.meta.env.DEV,
    sameSite: "lax",
    path: "/admin",
    maxAge: 12 * 60 * 60,
  });
}
