import { eq } from "drizzle-orm";
import { json } from "@sveltejs/kit";
import { db } from "void/db";
import { oauthClients } from "@schema";
import { verifyPassword } from "#server/crypto";
import { ensureSeeded } from "#server/seed";
import {
  parseClientAuthentication,
  type ClientAuthentication,
  type TokenRequestFields,
} from "#server/oidc-token";

const noStoreHeaders = {
  "cache-control": "no-store",
  pragma: "no-cache",
};

export type OAuthClientAuthenticationResult =
  | { readonly ok: true; readonly client: typeof oauthClients.$inferSelect }
  | { readonly ok: false; readonly response: Response };

function hasAuthenticatedClient(
  client: typeof oauthClients.$inferSelect,
  authentication: ClientAuthentication,
): authentication is Extract<
  ClientAuthentication,
  { method: "client_secret_basic" | "client_secret_post" }
> {
  return client.clientType === "confidential" && authentication.method !== "none";
}

function invalidClient(authenticate: boolean, endpoint: "token" | "revoke"): Response {
  const headers = new Headers(noStoreHeaders);
  if (authenticate) {
    headers.set("www-authenticate", `Basic realm="oauth2/${endpoint}"`);
  }
  return json(
    { error: "invalid_client", error_description: "Client authentication failed." },
    { status: 401, headers },
  );
}

export async function authenticateOAuthClient(
  request: Request,
  fields: Pick<TokenRequestFields, "clientId" | "clientSecret">,
  endpoint: "token" | "revoke" = "token",
): Promise<OAuthClientAuthenticationResult> {
  const authenticationResult = parseClientAuthentication(
    request.headers.get("authorization"),
    fields,
  );
  if (!authenticationResult.ok) {
    return {
      ok: false,
      response: invalidClient(request.headers.has("authorization"), endpoint),
    };
  }
  const authentication = authenticationResult.value;

  await ensureSeeded();
  const client = await db
    .select()
    .from(oauthClients)
    .where(eq(oauthClients.clientId, authentication.clientId))
    .get();
  if (!client) {
    return {
      ok: false,
      response: invalidClient(authentication.method === "client_secret_basic", endpoint),
    };
  }

  if (client.clientType === "public") {
    if (authentication.method !== "none") {
      return { ok: false, response: invalidClient(false, endpoint) };
    }
  } else if (
    !hasAuthenticatedClient(client, authentication) ||
    !(await verifyPassword(authentication.clientSecret, client.clientSecretHash))
  ) {
    return {
      ok: false,
      response: invalidClient(authentication.method === "client_secret_basic", endpoint),
    };
  }

  return { ok: true, client };
}
