import { and, eq, sql } from "drizzle-orm";
import { error, fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { db } from "void/db";
import { passkeyEnrollments, passkeys, refreshTokens, roles, userRoles, users } from "@schema";
import { getAdminSession, requireAdminSession } from "#server/admin-session";
import { generateOpaqueToken, hashOpaqueToken, PASSKEY_ONLY_PASSWORD_HASH } from "#server/crypto";
import { passkeyRelyingParty } from "#server/passkeys";
import { ensureSeeded } from "#server/seed";
import {
  AdminCreateRoleSchema,
  AdminCreateUserSchema,
  AdminDeletePasskeySchema,
  AdminDeleteRoleSchema,
  AdminDeleteUserSchema,
  AdminInviteUserSchema,
  AdminUpdateUserProfileSchema,
  AdminUserRoleSchema,
} from "#schemas/admin-user.schema";
import type { Actions, PageServerLoad } from "./$types";

const createUserAdapter = valibot(AdminCreateUserSchema);
const updateUserAdapter = valibot(AdminUpdateUserProfileSchema);
const userRoleAdapter = valibot(AdminUserRoleSchema);
const inviteUserAdapter = valibot(AdminInviteUserSchema);
const deleteUserAdapter = valibot(AdminDeleteUserSchema);
const deletePasskeyAdapter = valibot(AdminDeletePasskeySchema);
const createRoleAdapter = valibot(AdminCreateRoleSchema);
const deleteRoleAdapter = valibot(AdminDeleteRoleSchema);

export const load: PageServerLoad = async ({ request, cookies, setHeaders }) => {
  if (request.method === "GET") {
    setHeaders({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
  }
  const admin = await getAdminSession(cookies);
  if (!admin) redirect(303, "/admin/login");
  const [
    accounts,
    allRoles,
    assignments,
    credentials,
    createUserForm,
    updateUserForm,
    userRoleForm,
    inviteUserForm,
    deleteUserForm,
    deletePasskeyForm,
    createRoleForm,
    deleteRoleForm,
  ] = await Promise.all([
    db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        firstName: users.firstName,
        lastName: users.lastName,
      })
      .from(users),
    db.select({ id: roles.id, name: roles.name, description: roles.description }).from(roles),
    db.select({ userId: userRoles.userId, roleId: userRoles.roleId }).from(userRoles),
    db
      .select({ id: passkeys.id, userId: passkeys.userId, createdAt: passkeys.createdAt })
      .from(passkeys),
    superValidate(createUserAdapter, { id: "admin-user-create" }),
    superValidate(updateUserAdapter, { id: "admin-user-update" }),
    superValidate(userRoleAdapter, { id: "admin-user-role" }),
    superValidate(inviteUserAdapter, { id: "admin-user-invite" }),
    superValidate(deleteUserAdapter, { id: "admin-user-delete" }),
    superValidate(deletePasskeyAdapter, { id: "admin-passkey-delete" }),
    superValidate(createRoleAdapter, { id: "admin-role-create" }),
    superValidate(deleteRoleAdapter, { id: "admin-role-delete" }),
  ]);
  return {
    currentAdminId: admin.id,
    roles: allRoles,
    forms: {
      createUser: createUserForm,
      updateUser: updateUserForm,
      userRole: userRoleForm,
      inviteUser: inviteUserForm,
      deleteUser: deleteUserForm,
      deletePasskey: deletePasskeyForm,
      createRole: createRoleForm,
      deleteRole: deleteRoleForm,
    },
    users: accounts.map((user) => ({
      ...user,
      roleIds: assignments
        .filter((assignment) => assignment.userId === user.id)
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
    const admin = await requireAdminSession(cookies);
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
      .select({ id: roles.id })
      .from(roles)
      .where(eq(roles.name, "user"))
      .get();
    if (!userRole) error(500, "Default user role is missing");
    const origin = passkeyRelyingParty(url.toString()).origin;
    const token = generateOpaqueToken();
    const userId = crypto.randomUUID();
    await db.batch([
      db.insert(users).values({
        id: userId,
        username,
        email,
        firstName,
        lastName,
        passwordHash: PASSKEY_ONLY_PASSWORD_HASH,
        createdBy: admin.id,
        updatedBy: admin.id,
      }),
      db.insert(userRoles).values({ userId, roleId: userRole.id }),
      db.insert(passkeyEnrollments).values({
        tokenHash: await hashOpaqueToken(token),
        userId,
        expiresAt: Date.now() + 10 * 60_000,
      }),
    ]);
    return {
      form,
      enrollmentLink: `${origin}/passkeys/enroll#token=${token}`,
      message: "User created.",
    };
  },
  update: async ({ request, cookies, setHeaders }) => {
    headers(setHeaders);
    const admin = await requireAdminSession(cookies);
    const form = await superValidate(request, updateUserAdapter);
    if (!form.valid) return fail(400, { form });
    const { userId, email, firstName, lastName } = form.data;
    const user = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(eq(users.id, userId))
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
        updatedBy: admin.id,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(users.id, userId))
      .run();
    return message(form, "User updated.");
  },
  delete: async ({ request, cookies, setHeaders }) => {
    headers(setHeaders);
    await requireAdminSession(cookies);
    const form = await superValidate(request, deleteUserAdapter);
    if (!form.valid) return fail(400, { form });
    const { userId, confirmation } = form.data;
    const account = await db
      .select({ username: users.username })
      .from(users)
      .where(eq(users.id, userId))
      .get();
    if (!account || account.username !== confirmation) {
      return message(form, "Enter the correct username to confirm deletion.", { status: 400 });
    }
    const notAdmin = sql`NOT EXISTS (
      SELECT 1 FROM user_roles JOIN roles ON roles.id = user_roles.role_id
      WHERE user_roles.user_id = ${userId} AND roles.name = 'admin'
    )`;
    const [, deleted] = await db.batch([
      db.delete(refreshTokens).where(and(eq(refreshTokens.userId, userId), notAdmin)),
      db
        .delete(users)
        .where(and(eq(users.id, userId), notAdmin))
        .returning({ id: users.id }),
    ]);
    if (deleted.length === 0) {
      return message(form, "Remove the administrator role before deleting this user.", {
        status: 400,
      });
    }
    return message(form, "User deleted and refresh tokens revoked.");
  },
  invite: async ({ request, url, cookies, setHeaders }) => {
    headers(setHeaders);
    await requireAdminSession(cookies);
    const form = await superValidate(request, inviteUserAdapter);
    if (!form.valid) return fail(400, { form });
    const { userId } = form.data;
    const user = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).get();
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
    return {
      form,
      enrollmentLink: `${origin}/passkeys/enroll#token=${token}`,
      message: "Enrollment link created.",
    };
  },
  assignRole: async ({ request, cookies, setHeaders }) => {
    headers(setHeaders);
    await requireAdminSession(cookies);
    const form = await superValidate(request, userRoleAdapter);
    if (!form.valid) return fail(400, { form });
    const { userId, roleId } = form.data;
    const [user, role] = await Promise.all([
      db.select({ id: users.id }).from(users).where(eq(users.id, userId)).get(),
      db.select({ id: roles.id }).from(roles).where(eq(roles.id, roleId)).get(),
    ]);
    if (!user || !role) return message(form, "User or role not found.", { status: 404 });
    await db.insert(userRoles).values({ userId, roleId }).onConflictDoNothing().run();
    return message(form, "Role assigned.");
  },
  removeRole: async ({ request, cookies, setHeaders }) => {
    headers(setHeaders);
    const admin = await requireAdminSession(cookies);
    const form = await superValidate(request, userRoleAdapter);
    if (!form.valid) return fail(400, { form });
    const { userId, roleId } = form.data;
    const role = await db
      .select({ name: roles.name })
      .from(roles)
      .where(eq(roles.id, roleId))
      .get();
    if (!role) return message(form, "Role not found.", { status: 404 });
    if (role.name === "admin" && userId === admin.id) {
      return message(form, "You cannot remove your own administrator role.", { status: 400 });
    }
    const result = await db
      .delete(userRoles)
      .where(
        and(
          eq(userRoles.userId, userId),
          eq(userRoles.roleId, roleId),
          role.name === "admin"
            ? sql`(SELECT COUNT(*) FROM user_roles JOIN roles ON roles.id = user_roles.role_id WHERE roles.name = 'admin') > 1`
            : sql`1 = 1`,
        ),
      )
      .returning({ userId: userRoles.userId })
      .get();
    if (!result) {
      return message(
        form,
        "The role could not be removed; at least one administrator is required.",
        {
          status: 400,
        },
      );
    }
    return message(form, "Role removed.");
  },
  createRole: async ({ request, cookies, setHeaders }) => {
    headers(setHeaders);
    await requireAdminSession(cookies);
    const form = await superValidate(request, createRoleAdapter);
    if (!form.valid) return fail(400, { form });
    const { name, description } = form.data;
    const created = await db
      .insert(roles)
      .values({
        id: crypto.randomUUID(),
        name,
        description: description.trim(),
      })
      .onConflictDoNothing()
      .returning({ id: roles.id })
      .get();
    if (!created) return message(form, "That role already exists.", { status: 409 });
    return message(form, "Role created.");
  },
  deleteRole: async ({ request, cookies, setHeaders }) => {
    headers(setHeaders);
    await requireAdminSession(cookies);
    const form = await superValidate(request, deleteRoleAdapter);
    if (!form.valid) return fail(400, { form });
    const { roleId, confirmation } = form.data;
    const role = await db
      .select({ name: roles.name })
      .from(roles)
      .where(eq(roles.id, roleId))
      .get();
    if (!role || role.name !== confirmation || ["admin", "user"].includes(role.name)) {
      return message(form, "System roles cannot be deleted; enter the correct role name.", {
        status: 400,
      });
    }
    const deleted = await db
      .delete(roles)
      .where(
        and(
          eq(roles.id, roleId),
          sql`NOT EXISTS (SELECT 1 FROM user_roles WHERE user_roles.role_id = ${roleId})`,
        ),
      )
      .returning({ id: roles.id })
      .get();
    if (!deleted)
      return message(form, "Remove all role assignments before deleting this role.", {
        status: 400,
      });
    return message(form, "Role deleted.");
  },
  deletePasskey: async ({ request, cookies, setHeaders }) => {
    headers(setHeaders);
    await requireAdminSession(cookies);
    const form = await superValidate(request, deletePasskeyAdapter);
    if (!form.valid) return fail(400, { form });
    const { passkeyId: id } = form.data;
    const deleted = await db
      .delete(passkeys)
      .where(
        and(
          eq(passkeys.id, id),
          sql`(NOT EXISTS (
        SELECT 1 FROM user_roles JOIN roles ON roles.id = user_roles.role_id
        WHERE user_roles.user_id = ${passkeys.userId} AND roles.name = 'admin'
      ) OR EXISTS (
        SELECT 1 FROM passkeys AS other
        JOIN user_roles ON user_roles.user_id = other.user_id
        JOIN roles ON roles.id = user_roles.role_id
        WHERE roles.name = 'admin' AND other.id <> ${id}
      ))`,
        ),
      )
      .returning({ id: passkeys.id })
      .get();
    if (!deleted) {
      return message(form, "Passkey not found, or it is the last administrator passkey.", {
        status: 400,
      });
    }
    return message(form, "Passkey removed. Issue a new enrollment link if needed.");
  },
};
