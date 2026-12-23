import { and, eq, inArray, or, sql } from "drizzle-orm";
import { error, fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { db } from "void/db";
import {
  ACTIVE_ORGANIZATION_COOKIE,
  getAdminOrganizationSession,
  getAdminSession,
  requireOrganizationAdminSession,
} from "#server/admin-session";
import {
  organizationMembershipRoles,
  organizationMemberships,
  organizationRoles,
  passkeyEnrollments,
  passkeys,
  refreshTokens,
  users,
} from "@schema";
import { generateOpaqueToken, hashOpaqueToken, PASSKEY_ONLY_PASSWORD_HASH } from "#server/crypto";
import { passkeyRelyingParty } from "#server/passkeys";
import { ensureSeeded } from "#server/seed";
import {
  AdminCreateUserSchema,
  AdminDeletePasskeySchema,
  AdminDeleteUserSchema,
  AdminInviteUserSchema,
  AdminUpdateUserProfileSchema,
  AdminUserRoleSchema,
} from "#schemas/admin-user.schema";
import { recordAuditEvent } from "#server/services/audit-log";
import type { Actions, PageServerLoad } from "./$types";

const createUserAdapter = valibot(AdminCreateUserSchema);
const updateUserAdapter = valibot(AdminUpdateUserProfileSchema);
const userRoleAdapter = valibot(AdminUserRoleSchema);
const inviteUserAdapter = valibot(AdminInviteUserSchema);
const deleteUserAdapter = valibot(AdminDeleteUserSchema);
const deletePasskeyAdapter = valibot(AdminDeletePasskeySchema);

const USERS_PAGE_SIZE = 25;

export const load: PageServerLoad = async ({ request, url, cookies, setHeaders }) => {
  if (request.method === "GET") {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
  }
  const identity = await getAdminSession(cookies);
  if (!identity) redirect(303, "/admin/login");
  const admin = await getAdminOrganizationSession(
    cookies,
    cookies.get(ACTIVE_ORGANIZATION_COOKIE) ?? "",
  );
  if (!admin) redirect(303, "/admin");

  const q = url.searchParams.get("q")?.trim() ?? "";
  const roleId = url.searchParams.get("roleId")?.trim() ?? "";
  const parsedPage = Number.parseInt(url.searchParams.get("page") ?? "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const offset = (page - 1) * USERS_PAGE_SIZE;

  const userConditions = [
    eq(organizationMemberships.organizationId, admin.organization.id),
    eq(organizationMemberships.status, "active"),
  ];
  if (roleId) {
    userConditions.push(
      sql`EXISTS (
        SELECT 1 FROM organization_membership_roles omr
        WHERE omr.membership_id = ${organizationMemberships.id}
          AND omr.organization_id = ${admin.organization.id}
          AND omr.role_id = ${roleId}
      )`,
    );
  }
  if (q) {
    const pattern = `%${q}%`;
    const searchCond = or(
      sql`LOWER(${users.username}) LIKE LOWER(${pattern})`,
      sql`LOWER(${users.email}) LIKE LOWER(${pattern})`,
      sql`LOWER(${users.firstName}) LIKE LOWER(${pattern})`,
      sql`LOWER(${users.lastName}) LIKE LOWER(${pattern})`,
    );
    if (searchCond) userConditions.push(searchCond);
  }
  const whereUsers = and(...userConditions);

  const [
    accounts,
    countRow,
    allRoles,
    createUserForm,
    updateUserForm,
    userRoleForm,
    inviteUserForm,
    deleteUserForm,
    deletePasskeyForm,
  ] = await Promise.all([
    db
      .select({
        membershipId: organizationMemberships.id,
        id: users.id,
        username: users.username,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
      })
      .from(organizationMemberships)
      .innerJoin(users, eq(users.id, organizationMemberships.userId))
      .where(whereUsers)
      .orderBy(users.username)
      .limit(USERS_PAGE_SIZE)
      .offset(offset),
    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(organizationMemberships)
      .innerJoin(users, eq(users.id, organizationMemberships.userId))
      .where(whereUsers)
      .get(),
    db
      .select({
        id: organizationRoles.id,
        name: organizationRoles.name,
        description: organizationRoles.description,
      })
      .from(organizationRoles)
      .where(eq(organizationRoles.organizationId, admin.organization.id)),
    superValidate(createUserAdapter, { id: "admin-user-create" }),
    superValidate(updateUserAdapter, { id: "admin-user-update" }),
    superValidate(userRoleAdapter, { id: "admin-user-role" }),
    superValidate(inviteUserAdapter, { id: "admin-user-invite" }),
    superValidate(deleteUserAdapter, { id: "admin-user-delete" }),
    superValidate(deletePasskeyAdapter, { id: "admin-passkey-delete" }),
  ]);

  const membershipIds = accounts.map((account) => account.membershipId);
  const userIds = accounts.map((account) => account.id);
  const [assignments, credentials] = await Promise.all([
    membershipIds.length > 0
      ? db
          .select({
            membershipId: organizationMembershipRoles.membershipId,
            roleId: organizationMembershipRoles.roleId,
          })
          .from(organizationMembershipRoles)
          .where(
            and(
              eq(organizationMembershipRoles.organizationId, admin.organization.id),
              inArray(organizationMembershipRoles.membershipId, membershipIds),
            ),
          )
      : Promise.resolve([]),
    admin.isPlatformAdmin && userIds.length > 0
      ? db
          .select({ id: passkeys.id, userId: passkeys.userId, createdAt: passkeys.createdAt })
          .from(passkeys)
          .where(inArray(passkeys.userId, userIds))
      : Promise.resolve([]),
  ]);

  return {
    currentAdminId: admin.user.id,
    organization: admin.organization,
    isPlatformAdmin: admin.isPlatformAdmin,
    roles: allRoles,
    pagination: {
      page,
      pageSize: USERS_PAGE_SIZE,
      total: countRow?.count ?? 0,
    },
    filters: { q, roleId },
    forms: {
      createUser: createUserForm,
      updateUser: updateUserForm,
      userRole: userRoleForm,
      inviteUser: inviteUserForm,
      deleteUser: deleteUserForm,
      deletePasskey: deletePasskeyForm,
    },
    users: accounts.map(({ membershipId, ...user }) => ({
      ...user,
      roleIds: assignments
        .filter((assignment) => assignment.membershipId === membershipId)
        .map((assignment) => assignment.roleId),
      passkeys: credentials.filter((credential) => credential.userId === user.id),
    })),
  };
};

function headers(setHeaders: (headers: Record<string, string>) => void) {
  setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
}

export const actions: Actions = {
  create: async ({ request, url, cookies, setHeaders }) => {
    headers(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    await ensureSeeded();
    const form = await superValidate(request, createUserAdapter);
    if (!form.valid) return fail(400, { form });
    const { username, email, firstName, lastName } = form.data;
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(
        sql`${users.username} IN (${username}, ${email}) OR ${users.email} IN (${username}, ${email})`,
      )
      .get();
    if (existing)
      return message(form, "That username or email is already in use.", { status: 409 });
    const userRole = await db
      .select({ id: organizationRoles.id })
      .from(organizationRoles)
      .where(
        and(
          eq(organizationRoles.name, "user"),
          eq(organizationRoles.organizationId, admin.organization.id),
        ),
      )
      .get();
    if (!userRole) error(500, "Default user role is missing");
    const origin = passkeyRelyingParty(url.toString()).origin;
    const token = generateOpaqueToken();
    const userId = crypto.randomUUID();
    const membershipId = crypto.randomUUID();
    await db.batch([
      db.insert(users).values({
        id: userId,
        username,
        email,
        firstName,
        lastName,
        passwordHash: PASSKEY_ONLY_PASSWORD_HASH,
        createdBy: admin.user.id,
        updatedBy: admin.user.id,
      }),
      db.insert(organizationMemberships).values({
        id: membershipId,
        organizationId: admin.organization.id,
        userId,
        createdBy: admin.user.id,
        joinedAt: new Date().toISOString(),
      }),
      db.insert(organizationMembershipRoles).values({
        organizationId: admin.organization.id,
        membershipId,
        roleId: userRole.id,
      }),
      db.insert(passkeyEnrollments).values({
        tokenHash: await hashOpaqueToken(token),
        userId,
        expiresAt: Date.now() + 10 * 60_000,
      }),
    ]);
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "user.created",
      resourceType: "user",
      resourceId: userId,
      metadata: { username },
    });
    return {
      form,
      enrollmentLink: `${origin}/passkeys/enroll#token=${token}`,
      message: "User created.",
    };
  },
  update: async ({ request, cookies, setHeaders }) => {
    headers(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    if (!admin.isPlatformAdmin) error(403, "Platform administrator access is required");
    const form = await superValidate(request, updateUserAdapter);
    if (!form.valid) return fail(400, { form });
    const { userId, email, firstName, lastName } = form.data;
    const user = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .innerJoin(organizationMemberships, eq(organizationMemberships.userId, users.id))
      .where(
        and(
          eq(users.id, userId),
          eq(organizationMemberships.organizationId, admin.organization.id),
          eq(organizationMemberships.status, "active"),
        ),
      )
      .get();
    if (!user) return message(form, "User not found.", { status: 404 });
    const duplicate = await db
      .select({ id: users.id })
      .from(users)
      .where(
        sql`${users.id} <> ${userId} AND (${users.username} = ${email} OR ${users.email} = ${email})`,
      )
      .get();
    if (duplicate) return message(form, "That email is already in use.", { status: 409 });
    await db
      .update(users)
      .set({
        email,
        firstName,
        lastName,
        emailVerified: email === user.email ? undefined : false,
        updatedBy: admin.user.id,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(users.id, userId))
      .run();
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "user.updated",
      resourceType: "user",
      resourceId: userId,
      metadata: { emailChanged: email !== user.email },
    });
    return message(form, "User updated.");
  },
  delete: async ({ request, cookies, setHeaders }) => {
    headers(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, deleteUserAdapter);
    if (!form.valid) return fail(400, { form });
    const { userId, confirmation } = form.data;
    const account = await db
      .select({
        username: users.username,
        membershipId: organizationMemberships.id,
      })
      .from(organizationMemberships)
      .innerJoin(users, eq(users.id, organizationMemberships.userId))
      .where(
        and(
          eq(organizationMemberships.userId, userId),
          eq(organizationMemberships.organizationId, admin.organization.id),
          eq(organizationMemberships.status, "active"),
        ),
      )
      .get();
    if (!account || account.username !== confirmation) {
      return message(form, "Enter the correct username to confirm deletion.", { status: 400 });
    }
    const adminRole = await db
      .select({ id: organizationMembershipRoles.membershipId })
      .from(organizationMembershipRoles)
      .innerJoin(
        organizationRoles,
        and(
          eq(organizationRoles.id, organizationMembershipRoles.roleId),
          eq(organizationRoles.organizationId, organizationMembershipRoles.organizationId),
        ),
      )
      .where(
        and(
          eq(organizationMembershipRoles.organizationId, admin.organization.id),
          eq(organizationMembershipRoles.membershipId, account.membershipId),
          eq(organizationRoles.name, "admin"),
        ),
      )
      .get();
    if (adminRole) {
      return message(form, "Remove the administrator role before removing this user.", {
        status: 400,
      });
    }
    const deleted = await db
      .delete(organizationMemberships)
      .where(
        and(
          eq(organizationMemberships.id, account.membershipId),
          eq(organizationMemberships.organizationId, admin.organization.id),
          sql`NOT EXISTS (
            SELECT 1
            FROM organization_membership_roles AS current_roles
            INNER JOIN organization_roles AS current_role
              ON current_role.id = current_roles.role_id
              AND current_role.organization_id = current_roles.organization_id
            WHERE current_roles.organization_id = ${admin.organization.id}
              AND current_roles.membership_id = ${account.membershipId}
              AND current_role.name = 'admin'
              AND (
                SELECT COUNT(DISTINCT active_roles.membership_id)
                FROM organization_membership_roles AS active_roles
                INNER JOIN organization_roles AS active_role
                  ON active_role.id = active_roles.role_id
                  AND active_role.organization_id = active_roles.organization_id
                INNER JOIN organization_memberships AS active_memberships
                  ON active_memberships.id = active_roles.membership_id
                  AND active_memberships.organization_id = active_roles.organization_id
                WHERE active_roles.organization_id = ${admin.organization.id}
                  AND active_memberships.status = 'active'
                  AND active_role.name = 'admin'
              ) <= 1
          )`,
        ),
      )
      .returning({ id: organizationMemberships.id })
      .get();
    if (!deleted) {
      return message(form, "Remove the administrator role before deleting this user.", {
        status: 400,
      });
    }
    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date().toISOString() })
      .where(
        and(
          eq(refreshTokens.userId, userId),
          sql`EXISTS (
            SELECT 1 FROM organization_clients
            WHERE organization_clients.client_id = refresh_tokens.client_id
              AND organization_clients.organization_id = ${admin.organization.id}
          )`,
        ),
      )
      .run();
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "user.removed",
      resourceType: "user",
      resourceId: userId,
      metadata: { username: account.username },
    });
    return message(form, "User removed from this organization and its refresh tokens revoked.");
  },
  invite: async ({ request, url, cookies, setHeaders }) => {
    headers(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    if (!admin.isPlatformAdmin) error(403, "Platform administrator access is required");
    const form = await superValidate(request, inviteUserAdapter);
    if (!form.valid) return fail(400, { form });
    const { userId } = form.data;
    const user = await db
      .select({ id: users.id })
      .from(users)
      .innerJoin(organizationMemberships, eq(organizationMemberships.userId, users.id))
      .where(
        and(
          eq(users.id, userId),
          eq(organizationMemberships.organizationId, admin.organization.id),
          eq(organizationMemberships.status, "active"),
        ),
      )
      .get();
    if (!user) return message(form, "User not found.", { status: 404 });
    const origin = passkeyRelyingParty(url.toString()).origin;
    const token = generateOpaqueToken();
    await db
      .insert(passkeyEnrollments)
      .values({
        tokenHash: await hashOpaqueToken(token),
        userId,
        expiresAt: Date.now() + 10 * 60_000,
      })
      .run();
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "user.invite_created",
      resourceType: "user",
      resourceId: userId,
    });
    return {
      form,
      enrollmentLink: `${origin}/passkeys/enroll#token=${token}`,
      message: "Enrollment link created.",
    };
  },
  assignRole: async ({ request, cookies, setHeaders }) => {
    headers(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, userRoleAdapter);
    if (!form.valid) return fail(400, { form });
    const { userId, roleId } = form.data;
    const [membership, role] = await Promise.all([
      db
        .select({ id: organizationMemberships.id })
        .from(organizationMemberships)
        .where(
          and(
            eq(organizationMemberships.userId, userId),
            eq(organizationMemberships.organizationId, admin.organization.id),
            eq(organizationMemberships.status, "active"),
          ),
        )
        .get(),
      db
        .select({ id: organizationRoles.id })
        .from(organizationRoles)
        .where(
          and(
            eq(organizationRoles.id, roleId),
            eq(organizationRoles.organizationId, admin.organization.id),
          ),
        )
        .get(),
    ]);
    if (!membership || !role) return message(form, "User or role not found.", { status: 404 });
    await db
      .insert(organizationMembershipRoles)
      .values({
        organizationId: admin.organization.id,
        membershipId: membership.id,
        roleId: role.id,
      })
      .onConflictDoNothing()
      .run();
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "user.role_assigned",
      resourceType: "user",
      resourceId: userId,
      metadata: { roleId: role.id },
    });
    return message(form, "Role assigned.");
  },
  removeRole: async ({ request, cookies, setHeaders }) => {
    headers(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    const form = await superValidate(request, userRoleAdapter);
    if (!form.valid) return fail(400, { form });
    const { userId, roleId } = form.data;
    const [role, membership] = await Promise.all([
      db
        .select({ id: organizationRoles.id, name: organizationRoles.name })
        .from(organizationRoles)
        .where(
          and(
            eq(organizationRoles.id, roleId),
            eq(organizationRoles.organizationId, admin.organization.id),
          ),
        )
        .get(),
      db
        .select({ id: organizationMemberships.id })
        .from(organizationMemberships)
        .where(
          and(
            eq(organizationMemberships.userId, userId),
            eq(organizationMemberships.organizationId, admin.organization.id),
            eq(organizationMemberships.status, "active"),
          ),
        )
        .get(),
    ]);
    if (!role || !membership)
      return message(form, "Role or membership not found.", { status: 404 });
    if (userId === admin.user.id && role.name === "admin") {
      return message(form, "You cannot remove your own organization administrator role.", {
        status: 400,
      });
    }
    const adminCountConstraint =
      role.name === "admin"
        ? sql`(
          SELECT COUNT(DISTINCT active_memberships.id)
          FROM organization_memberships AS active_memberships
          INNER JOIN organization_membership_roles AS active_roles
            ON active_roles.membership_id = active_memberships.id
            AND active_roles.organization_id = active_memberships.organization_id
          INNER JOIN organization_roles AS active_role
            ON active_role.id = active_roles.role_id
            AND active_role.organization_id = active_roles.organization_id
          WHERE active_memberships.organization_id = ${admin.organization.id}
            AND active_memberships.status = 'active'
            AND active_role.name = 'admin'
        ) > 1`
        : sql`1 = 1`;
    const deleted = await db
      .delete(organizationMembershipRoles)
      .where(
        and(
          eq(organizationMembershipRoles.organizationId, admin.organization.id),
          eq(organizationMembershipRoles.membershipId, membership.id),
          eq(organizationMembershipRoles.roleId, role.id),
          adminCountConstraint,
        ),
      )
      .returning({ roleId: organizationMembershipRoles.roleId })
      .get();
    if (!deleted) {
      return message(
        form,
        "The role could not be removed; at least one organization administrator is required.",
        {
          status: 400,
        },
      );
    }
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "user.role_removed",
      resourceType: "user",
      resourceId: userId,
      metadata: { roleId: role.id },
    });
    return message(form, "Role removed.");
  },
  deletePasskey: async ({ request, cookies, setHeaders }) => {
    headers(setHeaders);
    const admin = await requireOrganizationAdminSession(cookies);
    if (!admin.isPlatformAdmin) error(403, "Platform administrator access is required");
    const form = await superValidate(request, deletePasskeyAdapter);
    if (!form.valid) return fail(400, { form });
    const { passkeyId: id } = form.data;
    const deleted = await db
      .delete(passkeys)
      .where(
        and(
          eq(passkeys.id, id),
          sql`(
            (
              NOT EXISTS (
                SELECT 1 FROM platform_admins
                WHERE platform_admins.user_id = passkeys.user_id
              )
              AND NOT EXISTS (
                SELECT 1
                FROM organization_memberships AS target_membership
                INNER JOIN organization_membership_roles AS target_roles
                  ON target_roles.membership_id = target_membership.id
                  AND target_roles.organization_id = target_membership.organization_id
                INNER JOIN organization_roles AS target_role
                  ON target_role.id = target_roles.role_id
                  AND target_role.organization_id = target_roles.organization_id
                WHERE target_membership.user_id = passkeys.user_id
                  AND target_membership.status = 'active'
                  AND target_role.name = 'admin'
              )
            )
            OR EXISTS (
              SELECT 1
              FROM passkeys AS other
              WHERE other.id <> ${id}
                AND (
                  EXISTS (
                    SELECT 1 FROM platform_admins
                    WHERE platform_admins.user_id = other.user_id
                  )
                  OR EXISTS (
                    SELECT 1
                    FROM organization_memberships AS other_membership
                    INNER JOIN organization_membership_roles AS other_roles
                      ON other_roles.membership_id = other_membership.id
                      AND other_roles.organization_id = other_membership.organization_id
                    INNER JOIN organization_roles AS other_role
                      ON other_role.id = other_roles.role_id
                      AND other_role.organization_id = other_roles.organization_id
                    WHERE other_membership.user_id = other.user_id
                      AND other_membership.status = 'active'
                      AND other_role.name = 'admin'
                  )
                )
            )
          )`,
        ),
      )
      .returning({ id: passkeys.id })
      .get();
    if (!deleted) {
      return message(form, "Passkey not found, or it is the last administrator passkey.", {
        status: 400,
      });
    }
    await recordAuditEvent({
      organizationId: admin.organization.id,
      actorId: admin.user.id,
      action: "passkey.deleted",
      resourceType: "passkey",
      resourceId: id,
    });
    return message(form, "Passkey removed. Issue a new enrollment link if needed.");
  },
};
