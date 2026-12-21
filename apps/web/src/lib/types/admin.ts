import type { SuperValidated } from "sveltekit-superforms";
import type {
  AdminDeletePasskeyInput,
  AdminDeleteUserInput,
  AdminInviteUserInput,
  AdminUpdateUserProfileInput,
  AdminUserRoleInput,
} from "#schemas/admin-user.schema";

export type AdminRole = { id: string; name: string; description: string | null };

export type AdminUser = {
  id: string;
  username: string;
  email: string;
  firstName: string;
  lastName: string;
  roleIds: string[];
  passkeys: { id: string; createdAt: string }[];
};

export type AdminUserManagementProps = {
  user: AdminUser;
  roles: AdminRole[];
  currentAdminId: string;
  organizationName: string;
  canManageGlobalProfile: boolean;
  canManagePasskeys: boolean;
  forms: {
    updateUser: SuperValidated<AdminUpdateUserProfileInput>;
    userRole: SuperValidated<AdminUserRoleInput>;
    inviteUser: SuperValidated<AdminInviteUserInput>;
    deleteUser: SuperValidated<AdminDeleteUserInput>;
    deletePasskey: SuperValidated<AdminDeletePasskeyInput>;
  };
};

export type AdminRemoveRoleFormProps = {
  userId: string;
  username: string;
  roleId: string;
  roleName: string;
  formData: SuperValidated<AdminUserRoleInput>;
};

export type AdminDeleteRoleFormProps = {
  roleId: string;
  roleName: string;
  assignedUsers: number;
  formData: SuperValidated<import("#schemas/admin-user.schema").AdminDeleteRoleInput>;
};

export type AdminDeletePasskeyFormProps = {
  passkeyId: string;
  username: string;
  createdAt: string;
  formData: SuperValidated<AdminDeletePasskeyInput>;
};
