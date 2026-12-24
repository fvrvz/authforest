import { sql } from "void/db";
import { index, integer, primaryKey, sqliteTable, text } from "void/schema-d1";
import { foreignKey, uniqueIndex } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  username: text("username").notNull().unique(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  passwordHash: text("password_hash").notNull(),
  firstName: text("first_name").notNull().default(""),
  lastName: text("last_name").notNull().default(""),
  avatarUrl: text("avatar_url"),
  dob: text("dob"),
  createdBy: text("created_by").notNull().default("system"),
  updatedBy: text("updated_by").notNull().default("system"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const roles = sqliteTable("roles", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  description: text("description").notNull().default(""),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const userRoles = sqliteTable(
  "user_roles",
  {
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roleId: text("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.roleId] })],
);

export const organizations = sqliteTable("organizations", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  status: text("status", { enum: ["active", "suspended"] })
    .notNull()
    .default("active"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const platformAdmins = sqliteTable("platform_admins", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  createdBy: text("created_by").notNull().default("system"),
});

export const organizationMemberships = sqliteTable(
  "organization_memberships",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status", { enum: ["active", "invited", "suspended"] })
      .notNull()
      .default("active"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    createdBy: text("created_by").notNull().default("system"),
    joinedAt: text("joined_at"),
  },
  (table) => [
    uniqueIndex("organization_memberships_org_user_unique").on(table.organizationId, table.userId),
    uniqueIndex("organization_memberships_id_org_unique").on(table.id, table.organizationId),
    index("organization_memberships_user_idx").on(table.userId),
  ],
);

export const organizationRoles = sqliteTable(
  "organization_roles",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    isSystem: integer("is_system", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    uniqueIndex("organization_roles_org_name_unique").on(table.organizationId, table.name),
    uniqueIndex("organization_roles_id_org_unique").on(table.id, table.organizationId),
  ],
);

export const organizationMembershipRoles = sqliteTable(
  "organization_membership_roles",
  {
    organizationId: text("organization_id").notNull(),
    membershipId: text("membership_id").notNull(),
    roleId: text("role_id").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    primaryKey({
      columns: [table.organizationId, table.membershipId, table.roleId],
    }),
    foreignKey({
      name: "organization_membership_roles_membership_fk",
      columns: [table.membershipId, table.organizationId],
      foreignColumns: [organizationMemberships.id, organizationMemberships.organizationId],
    }).onDelete("cascade"),
    foreignKey({
      name: "organization_membership_roles_role_fk",
      columns: [table.roleId, table.organizationId],
      foreignColumns: [organizationRoles.id, organizationRoles.organizationId],
    }).onDelete("cascade"),
    index("organization_membership_roles_membership_idx").on(
      table.organizationId,
      table.membershipId,
    ),
  ],
);

export const organizationGroups = sqliteTable(
  "organization_groups",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    uniqueIndex("organization_groups_org_name_unique").on(table.organizationId, table.name),
    uniqueIndex("organization_groups_id_org_unique").on(table.id, table.organizationId),
  ],
);

export const organizationGroupMemberships = sqliteTable(
  "organization_group_memberships",
  {
    organizationId: text("organization_id").notNull(),
    membershipId: text("membership_id").notNull(),
    groupId: text("group_id").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    primaryKey({
      columns: [table.organizationId, table.membershipId, table.groupId],
    }),
    foreignKey({
      name: "organization_group_memberships_membership_fk",
      columns: [table.membershipId, table.organizationId],
      foreignColumns: [organizationMemberships.id, organizationMemberships.organizationId],
    }).onDelete("cascade"),
    foreignKey({
      name: "organization_group_memberships_group_fk",
      columns: [table.groupId, table.organizationId],
      foreignColumns: [organizationGroups.id, organizationGroups.organizationId],
    }).onDelete("cascade"),
    index("organization_group_memberships_group_idx").on(table.organizationId, table.groupId),
  ],
);

export const organizationGroupRoles = sqliteTable(
  "organization_group_roles",
  {
    organizationId: text("organization_id").notNull(),
    groupId: text("group_id").notNull(),
    roleId: text("role_id").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    primaryKey({
      columns: [table.organizationId, table.groupId, table.roleId],
    }),
    foreignKey({
      name: "organization_group_roles_group_fk",
      columns: [table.groupId, table.organizationId],
      foreignColumns: [organizationGroups.id, organizationGroups.organizationId],
    }).onDelete("cascade"),
    foreignKey({
      name: "organization_group_roles_role_fk",
      columns: [table.roleId, table.organizationId],
      foreignColumns: [organizationRoles.id, organizationRoles.organizationId],
    }).onDelete("cascade"),
    index("organization_group_roles_role_idx").on(table.organizationId, table.roleId),
  ],
);

export const organizationClients = sqliteTable(
  "organization_clients",
  {
    clientId: text("client_id")
      .primaryKey()
      .references(() => oauthClients.clientId, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [index("organization_clients_org_idx").on(table.organizationId)],
);

export const organizationAuthPolicies = sqliteTable("organization_auth_policies", {
  organizationId: text("organization_id")
    .primaryKey()
    .references(() => organizations.id, { onDelete: "cascade" }),
  passwordAllowed: integer("password_allowed", { mode: "boolean" }).notNull().default(true),
  passkeyAllowed: integer("passkey_allowed", { mode: "boolean" }).notNull().default(true),
  requireVerifiedEmail: integer("require_verified_email", { mode: "boolean" })
    .notNull()
    .default(false),
  requireMfa: integer("require_mfa", { mode: "boolean" }).notNull().default(false),
  sessionLifetimeHours: integer("session_lifetime_hours").notNull().default(12),
  sessionLifetimeSeconds: integer("session_lifetime_seconds").notNull().default(7200),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedBy: text("updated_by").notNull().default("system"),
});

export const organizationAuditEvents = sqliteTable(
  "organization_audit_events",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id").references(() => organizations.id),
    actorId: text("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id"),
    requestId: text("request_id"),
    metadataJson: text("metadata_json").notNull().default("{}"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    index("organization_audit_events_org_created_idx").on(table.organizationId, table.createdAt),
    index("organization_audit_events_actor_created_idx").on(table.actorId, table.createdAt),
  ],
);

export const oauthClients = sqliteTable("oauth_clients", {
  id: text("id").primaryKey(),
  clientId: text("client_id").notNull().unique(),
  clientSecretHash: text("client_secret_hash").notNull().default(""),
  clientName: text("client_name").notNull(),
  clientType: text("client_type", { enum: ["public", "confidential"] })
    .notNull()
    .default("confidential"),
  passwordLoginEnabled: integer("password_login_enabled", { mode: "boolean" })
    .notNull()
    .default(true),
  passkeyLoginEnabled: integer("passkey_login_enabled", { mode: "boolean" })
    .notNull()
    .default(false),
  clientPublicJwk: text("client_public_jwk"),
  redirectUrisJson: text("redirect_uris_json").notNull().default("[]"),
  postLogoutRedirectUrisJson: text("post_logout_redirect_uris_json").notNull().default("[]"),
  scopes: text("scopes").notNull().default("openid profile email"),
  grantTypes: text("grant_types").notNull().default("authorization_code"),
  accessTokenExpiryMinutes: integer("access_token_expiry_minutes").notNull().default(15),
  refreshTokenExpiryHours: integer("refresh_token_expiry_hours").notNull().default(2),
  idTokenExpiryMinutes: integer("id_token_expiry_minutes").notNull().default(15),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const refreshTokens = sqliteTable(
  "refresh_tokens",
  {
    jti: text("jti").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    username: text("username").notNull(),
    clientId: text("client_id").notNull().default(""),
    scope: text("scope").notNull().default("openid profile email"),
    accessTokenId: text("access_token_id").notNull(),
    issuedAt: text("issued_at").notNull(),
    expiresAt: text("expires_at").notNull(),
    familyId: text("family_id"),
    familyExpiresAt: text("family_expires_at"),
    authTime: text("auth_time"),
    consumedAt: text("consumed_at"),
    rotationId: text("rotation_id"),
    revokedAt: text("revoked_at"),
  },
  (table) => [
    index("refresh_tokens_family_id_idx").on(table.familyId),
    index("refresh_tokens_family_expires_at_idx").on(table.familyExpiresAt),
  ],
);

export const authorizationCodes = sqliteTable("authorization_codes", {
  codeHash: text("code_hash").primaryKey(),
  clientId: text("client_id")
    .notNull()
    .references(() => oauthClients.clientId, { onDelete: "cascade" }),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  username: text("username").notNull(),
  redirectUri: text("redirect_uri").notNull(),
  scope: text("scope").notNull().default(""),
  nonce: text("nonce").notNull().default(""),
  codeChallenge: text("code_challenge").notNull().default(""),
  codeChallengeMethod: text("code_challenge_method").notNull().default(""),
  issuedAt: text("issued_at").notNull(),
  expiresAt: text("expires_at").notNull(),
});

export const revokedAccessTokens = sqliteTable("revoked_access_tokens", {
  jti: text("jti").primaryKey(),
  issuedAt: text("issued_at").notNull(),
  expiresAt: text("expires_at").notNull(),
});

export const uiSessions = sqliteTable("ui_sessions", {
  sessionHash: text("session_hash").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  username: text("username").notNull(),
  issuedAt: text("issued_at").notNull(),
  expiresAt: text("expires_at").notNull(),
});

export const authLoginRateLimits = sqliteTable(
  "auth_login_rate_limits",
  {
    keyHash: text("key_hash").primaryKey(),
    windowStartedAt: integer("window_started_at").notNull(),
    attemptCount: integer("attempt_count").notNull(),
    expiresAt: integer("expires_at").notNull(),
  },
  (table) => [index("auth_login_rate_limits_expires_at_idx").on(table.expiresAt)],
);

export const passwordResetTokens = sqliteTable("password_reset_tokens", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: text("expires_at").notNull(),
  used: integer("used", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const passkeys = sqliteTable("passkeys", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  publicKey: text("public_key").notNull(),
  counter: integer("counter").notNull(),
  transportsJson: text("transports_json").notNull().default("[]"),
  deviceType: text("device_type").notNull(),
  backedUp: integer("backed_up", { mode: "boolean" }).notNull(),
  createdAt: text("created_at").notNull(),
});

export const passkeyEnrollments = sqliteTable("passkey_enrollments", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(),
});

export const userTotpCredentials = sqliteTable("user_totp_credentials", {
  userId: text("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  secretEncrypted: text("secret_encrypted").notNull(),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(false),
  recoveryCodeHashesJson: text("recovery_code_hashes_json").notNull().default("[]"),
  lastUsedStep: integer("last_used_step"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const passkeyChallenges = sqliteTable("passkey_challenges", {
  sessionHash: text("session_hash").primaryKey(),
  challenge: text("challenge").notNull(),
  purpose: text("purpose", { enum: ["registration", "authentication"] }).notNull(),
  userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
  contextHash: text("context_hash").notNull(),
  expiresAt: integer("expires_at").notNull(),
});

export const clientAssertionJtis = sqliteTable("client_assertion_jtis", {
  jtiHash: text("jti_hash").primaryKey(),
  expiresAt: integer("expires_at").notNull(),
});

export const organizationIdentityProviders = sqliteTable(
  "organization_identity_providers",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    issuerUrl: text("issuer_url").notNull(),
    clientId: text("client_id").notNull(),
    clientSecretEncrypted: text("client_secret_encrypted").notNull(),
    scopes: text("scopes").notNull().default("openid profile email"),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    uniqueIndex("organization_identity_providers_org_slug_idx").on(
      table.organizationId,
      table.slug,
    ),
    index("organization_identity_providers_org_idx").on(table.organizationId),
  ],
);

export const oidcFederationStates = sqliteTable(
  "oidc_federation_states",
  {
    stateHash: text("state_hash").primaryKey(),
    providerId: text("provider_id")
      .notNull()
      .references(() => organizationIdentityProviders.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    nonce: text("nonce").notNull(),
    codeVerifier: text("code_verifier").notNull(),
    returnTo: text("return_to").notNull().default("/admin/overview"),
    expiresAt: text("expires_at").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [index("oidc_federation_states_expires_at_idx").on(table.expiresAt)],
);

export const organizationScimTokens = sqliteTable(
  "organization_scim_tokens",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    prefix: text("prefix").notNull(),
    lastUsedAt: text("last_used_at"),
    revokedAt: text("revoked_at"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [index("organization_scim_tokens_org_idx").on(table.organizationId)],
);

export const organizationWebhooks = sqliteTable(
  "organization_webhooks",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    url: text("url").notNull(),
    eventsJson: text("events_json").notNull().default("[]"),
    secretEncrypted: text("secret_encrypted").notNull(),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    lastDeliveredAt: text("last_delivered_at"),
    lastStatus: integer("last_status"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [index("organization_webhooks_org_idx").on(table.organizationId)],
);
