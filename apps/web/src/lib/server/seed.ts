import { eq } from "drizzle-orm";
import { db } from "void/db";
import { env } from "void/env";
import { oauthClients, roles, userRoles, users } from "@schema";
import { hashPassword, verifyPassword } from "#server/crypto";

let seededPromise: Promise<void> | undefined;

async function seedClicureLocalClient(): Promise<void> {
  if (!env.SEED_CLICURE_LOCAL_CLIENT) {
    return;
  }
  if (!import.meta.env.DEV) {
    throw new Error("The CliCure local OAuth client can only be seeded in development");
  }

  const clientSecret = env.CLICURE_LOCAL_CLIENT_SECRET;
  if (!clientSecret) {
    throw new Error("SEED_CLICURE_LOCAL_CLIENT requires CLICURE_LOCAL_CLIENT_SECRET");
  }

  const clientId = "clicure-local-dev";
  const redirectUri = "http://localhost:5174/api/auth/callback/authforest";
  const postLogoutRedirectUri = "http://localhost:5174/login";
  let client = await db.select().from(oauthClients).where(eq(oauthClients.clientId, clientId)).get();

  if (!client) {
    await db
      .insert(oauthClients)
      .values({
        id: crypto.randomUUID(),
        clientId,
        clientSecretHash: await hashPassword(clientSecret),
        clientName: "CliCure local development",
        clientType: "confidential",
        redirectUrisJson: JSON.stringify([redirectUri]),
        postLogoutRedirectUrisJson: JSON.stringify([postLogoutRedirectUri]),
        scopes: "openid profile email offline_access profile:write",
        grantTypes: "authorization_code refresh_token",
      })
      .onConflictDoNothing();
    client = await db.select().from(oauthClients).where(eq(oauthClients.clientId, clientId)).get();
  }

  if (
    !client ||
    client.clientType !== "confidential" ||
    !(await verifyPassword(clientSecret, client.clientSecretHash)) ||
    client.redirectUrisJson !== JSON.stringify([redirectUri]) ||
    client.postLogoutRedirectUrisJson !== JSON.stringify([postLogoutRedirectUri])
  ) {
    throw new Error("The configured CliCure local OAuth client conflicts with the local database");
  }

  const scopes = new Set(client.scopes.split(/\s+/).filter(Boolean));
  const missingScopes = ["offline_access", "profile:write"].filter((scope) => !scopes.has(scope));
  if (missingScopes.length > 0) {
    await db
      .update(oauthClients)
      .set({ scopes: [...scopes, ...missingScopes].join(" ") })
      .where(eq(oauthClients.clientId, clientId));
  }
}

async function runSeed(setPhase: (phase: string) => void): Promise<void> {
  setPhase("admin_role");
  let adminRole = await db.select().from(roles).where(eq(roles.name, "admin")).get();
  if (!adminRole) {
    const id = crypto.randomUUID();
    await db
      .insert(roles)
      .values({ id, name: "admin", description: "Administrator with full platform access" })
      .onConflictDoNothing();
    adminRole = await db.select().from(roles).where(eq(roles.name, "admin")).get();
  }

  setPhase("user_role");
  const userRole = await db.select().from(roles).where(eq(roles.name, "user")).get();
  if (!userRole) {
    await db
      .insert(roles)
      .values({
        id: crypto.randomUUID(),
        name: "user",
        description: "Standard authenticated user",
      })
      .onConflictDoNothing();
  }

  setPhase("bootstrap_admin");
  if (env.SEED_DEFAULT_ADMIN) {
    const username = env.BOOTSTRAP_ADMIN_USERNAME;
    const email = env.BOOTSTRAP_ADMIN_EMAIL;
    const password = env.BOOTSTRAP_ADMIN_PASSWORD;
    if (!username || !email || !password) {
      throw new Error(
        "SEED_DEFAULT_ADMIN requires BOOTSTRAP_ADMIN_USERNAME, BOOTSTRAP_ADMIN_EMAIL, and BOOTSTRAP_ADMIN_PASSWORD",
      );
    }

    let bootstrapAdmin = await db.select().from(users).where(eq(users.username, username)).get();
    if (!bootstrapAdmin) {
      const id = crypto.randomUUID();
      const passwordHash = await hashPassword(password);
      await db
        .insert(users)
        .values({
          id,
          username,
          email,
          passwordHash,
          firstName: username,
          lastName: "",
          createdBy: "seed",
          updatedBy: "seed",
        })
        .onConflictDoNothing();
      bootstrapAdmin = await db.select().from(users).where(eq(users.username, username)).get();
    }

    if (!bootstrapAdmin || bootstrapAdmin.email !== email) {
      throw new Error(
        "Unable to seed bootstrap admin; username or email conflicts with another user",
      );
    }
    if (!(await verifyPassword(password, bootstrapAdmin.passwordHash))) {
      throw new Error("Bootstrap admin credentials do not match the existing user");
    }

    if (!adminRole) {
      throw new Error("Unable to seed bootstrap admin because the admin role is missing");
    }

    await db
      .insert(userRoles)
      .values({ userId: bootstrapAdmin.id, roleId: adminRole.id })
      .onConflictDoNothing();
  }

  setPhase("admin_panel_client");
  const existingClient = await db
    .select()
    .from(oauthClients)
    .where(eq(oauthClients.clientId, "idp-admin-panel"))
    .get();

  if (!existingClient) {
    const redirectUrisValue = env.ADMIN_PANEL_REDIRECT_URIS;
    if (typeof redirectUrisValue !== "string" || !redirectUrisValue.trim()) {
      if (import.meta.env.DEV) {
        throw new Error("ADMIN_PANEL_REDIRECT_URIS is required to seed the admin panel client");
      }
      console.warn(
        JSON.stringify({
          event: "app.seed_skipped",
          reason: "admin_panel_redirect_uris_not_configured",
        }),
      );
    } else {
      const redirectUris = redirectUrisValue
        .split(",")
        .map((u) => u.trim())
        .filter((u) => u.length > 0);
      await db
        .insert(oauthClients)
        .values({
          id: crypto.randomUUID(),
          clientId: "idp-admin-panel",
          clientSecretHash: "",
          clientName: "AuthForest Admin Console",
          clientType: "public",
          redirectUrisJson: JSON.stringify(redirectUris),
          scopes: "openid profile email",
          grantTypes: "authorization_code refresh_token",
          accessTokenExpiryMinutes: 15,
          refreshTokenExpiryHours: 2,
          idTokenExpiryMinutes: 15,
        })
        .onConflictDoNothing();
    }
  }

  setPhase("clicure_local_client");
  await seedClicureLocalClient();
}

export async function ensureSeeded(): Promise<void> {
  if (!seededPromise) {
    let phase = "start";
    seededPromise = runSeed((nextPhase) => {
      phase = nextPhase;
    }).catch((error: unknown) => {
      seededPromise = undefined;
      console.error(
        JSON.stringify({
          event: "app.seed_failed",
          phase,
          errorType: error instanceof Error ? error.name : typeof error,
          errorMessage: error instanceof TypeError ? error.message : undefined,
        }),
      );
      throw error;
    });
  }
  await seededPromise;
}
