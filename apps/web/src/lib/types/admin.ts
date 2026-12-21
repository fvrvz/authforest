import type { SuperValidated } from "sveltekit-superforms";
import type {
  AdminClientDeleteInput,
  AdminClientDetailsInput,
  AdminClientMethodsInput,
  AdminClientPublicKeyInput,
} from "#schemas/admin-client.schema";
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

export type AdminUserCardProps = {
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

export type AdminClient = {
  clientId: string;
  clientName: string;
  clientType: "public" | "confidential";
  clientPublicJwk: string | null;
  redirectUris: string[];
  logoutUris: string[];
  scopes: string;
  grantTypes: string;
  passwordLoginEnabled: boolean;
  passkeyLoginEnabled: boolean;
};

export type AdminClientCardProps = {
  client: AdminClient;
  forms: {
    details: SuperValidated<AdminClientDetailsInput>;
    methods: SuperValidated<AdminClientMethodsInput>;
    publicKey: SuperValidated<AdminClientPublicKeyInput>;
    deleteClient: SuperValidated<AdminClientDeleteInput>;
  };
};

export type AdminRemoveRoleFormProps = {
  userId: string;
  roleId: string;
  roleName: string;
  formData: SuperValidated<AdminUserRoleInput>;
};

export type AdminDeleteRoleFormProps = {
  roleId: string;
  roleName: string;
  formData: SuperValidated<import("#schemas/admin-user.schema").AdminDeleteRoleInput>;
};

export type AdminDeletePasskeyFormProps = {
  passkeyId: string;
  formData: SuperValidated<AdminDeletePasskeyInput>;
};
