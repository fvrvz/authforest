import { eq } from "drizzle-orm";
import { db } from "void/db";
import { roles, userRoles, users } from "@schema";
import type { UpdateUserProfileInput } from "#schemas/user.schema";

export interface UserProfileDto {
  id: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string | null;
  updatedBy: string | null;
  fullName: string;
  email: string;
  firstName: string;
  lastName: string;
  DOB: string;
  username: string;
  roles: Array<{ id: string; name: string; description: string }>;
}

export type UpdateUserProfileResult =
  | { kind: "empty" }
  | { kind: "not-found" }
  | { kind: "email-conflict" }
  | { kind: "updated"; user: UserProfileDto };

export async function updateUserProfile(
  username: string,
  input: UpdateUserProfileInput,
): Promise<UpdateUserProfileResult> {
  const hasChanges = Object.values(input).some((value) => value !== undefined);
  if (!hasChanges) {
    return { kind: "empty" };
  }

  const currentUser = await db.select().from(users).where(eq(users.username, username)).get();
  if (!currentUser) {
    return { kind: "not-found" };
  }

  const emailChanged = input.email !== undefined && input.email !== currentUser.email;
  if (input.email !== undefined && emailChanged) {
    const emailOwner = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, input.email))
      .get();
    if (emailOwner && emailOwner.id !== currentUser.id) {
      return { kind: "email-conflict" };
    }
  }

  const updatedUser = await db
    .update(users)
    .set({
      ...(input.email === undefined ? {} : { email: input.email }),
      ...(input.firstName === undefined ? {} : { firstName: input.firstName }),
      ...(input.lastName === undefined ? {} : { lastName: input.lastName }),
      ...(input.DOB === undefined ? {} : { dob: input.DOB }),
      ...(emailChanged ? { emailVerified: false } : {}),
      updatedAt: new Date().toISOString(),
      updatedBy: username,
    })
    .where(eq(users.id, currentUser.id))
    .returning()
    .get();

  if (!updatedUser) {
    return { kind: "not-found" };
  }

  const roleRows = await db
    .select({ id: roles.id, name: roles.name, description: roles.description })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, updatedUser.id));

  return {
    kind: "updated",
    user: {
      id: updatedUser.id,
      createdAt: updatedUser.createdAt,
      createdBy: updatedUser.createdBy,
      updatedAt: updatedUser.updatedAt,
      updatedBy: updatedUser.updatedBy,
      fullName: `${updatedUser.firstName} ${updatedUser.lastName}`,
      email: updatedUser.email,
      firstName: updatedUser.firstName,
      lastName: updatedUser.lastName,
      DOB: updatedUser.dob ?? "",
      username: updatedUser.username,
      roles: roleRows,
    },
  };
}
