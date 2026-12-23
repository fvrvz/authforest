import { and, eq, lte } from "drizzle-orm";
import { decodeProtectedHeader, errors, importJWK, jwtVerify, type JWK } from "jose";
import { db } from "void/db";
import { clientAssertionJtis, oauthClients, organizationClients, organizations } from "@schema";
import { hashOpaqueToken, verifyClientSecretHash, verifyPassword } from "#server/crypto";
import { resolveIssuer } from "#server/auth-helpers";
import { ensureSeeded } from "#server/seed";
import { recordAuthDecision } from "#server/services/auth-decisions";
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
  | {
      readonly ok: true;
      readonly client: typeof oauthClients.$inferSelect;
      readonly organizationId: string;
    }
  | { readonly ok: false; readonly response: Response };

function hasAuthenticatedClient(
  client: typeof oauthClients.$inferSelect,
  authentication: ClientAuthentication,
): authentication is Extract<
  ClientAuthentication,
  { method: "client_secret_basic" | "client_secret_post" }
> {
  return (
    client.clientType === "confidential" &&
    (authentication.method === "client_secret_basic" ||
      authentication.method === "client_secret_post")
  );
}

async function verifyClientAssertion(
  assertion: string,
  clientId: string,
  publicJwkJson: string,
  audience: string,
): Promise<boolean> {
  const parsed: unknown = JSON.parse(publicJwkJson);
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("kty" in parsed) ||
    parsed.kty !== "EC" ||
    !("crv" in parsed) ||
    parsed.crv !== "P-256" ||
    !("x" in parsed) ||
    typeof parsed.x !== "string" ||
    !("y" in parsed) ||
    typeof parsed.y !== "string" ||
    "d" in parsed
  ) {
    throw new Error("OAuth client public key configuration is invalid");
  }
  const jwk: JWK = {
    kty: "EC",
    crv: "P-256",
    x: parsed.x,
    y: parsed.y,
    kid: "kid" in parsed && typeof parsed.kid === "string" ? parsed.kid : undefined,
  };
  const key = await importJWK(jwk, "ES256");
  let claims: Awaited<ReturnType<typeof jwtVerify>>["payload"];
  try {
    const header = decodeProtectedHeader(assertion);
    if (typeof jwk.kid === "string" && header.kid !== jwk.kid) return false;
    ({ payload: claims } = await jwtVerify(assertion, key, {
      algorithms: ["ES256"],
      issuer: clientId,
      subject: clientId,
      audience,
      requiredClaims: ["iss", "sub", "aud", "exp", "iat", "jti"],
      maxTokenAge: "2m",
      clockTolerance: 30,
    }));
  } catch (cause) {
    if (cause instanceof errors.JOSEError) return false;
    throw cause;
  }
  const now = Math.floor(Date.now() / 1000);
  if (
    typeof claims.jti !== "string" ||
    claims.jti.length === 0 ||
    claims.jti.length > 256 ||
    typeof claims.iat !== "number" ||
    claims.iat > now + 30 ||
    typeof claims.exp !== "number" ||
    claims.exp <= now ||
    claims.exp <= claims.iat ||
    claims.exp - claims.iat > 120
  )
    return false;

  const jtiHash = await hashOpaqueToken(`${clientId}\0${claims.jti}`);
  const inserted = await db
    .insert(clientAssertionJtis)
    .values({
      jtiHash,
      expiresAt: claims.exp + 30,
    })
    .onConflictDoNothing()
    .returning({ jtiHash: clientAssertionJtis.jtiHash })
    .get();
  await db.delete(clientAssertionJtis).where(lte(clientAssertionJtis.expiresAt, now)).run();
  return inserted !== undefined;
}

function invalidClient(authenticate: boolean, endpoint: "token" | "revoke"): Response {
  const headers = new Headers(noStoreHeaders);
  if (authenticate) {
    headers.set("www-authenticate", `Basic realm="oauth2/${endpoint}"`);
  }
  return Response.json(
    { error: "invalid_client", error_description: "Client authentication failed." },
    { status: 401, headers },
  );
}

export async function authenticateOAuthClient(
  request: Request,
  fields: Pick<
    TokenRequestFields,
    "clientId" | "clientSecret" | "clientAssertion" | "clientAssertionType"
  >,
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
  const clientRecord = await db
    .select({
      client: oauthClients,
      organizationId: organizationClients.organizationId,
    })
    .from(oauthClients)
    .innerJoin(organizationClients, eq(organizationClients.clientId, oauthClients.clientId))
    .innerJoin(organizations, eq(organizations.id, organizationClients.organizationId))
    .where(
      and(eq(oauthClients.clientId, authentication.clientId), eq(organizations.status, "active")),
    )
    .get();
  if (!clientRecord) {
    return {
      ok: false,
      response: invalidClient(authentication.method === "client_secret_basic", endpoint),
    };
  }
  const { client, organizationId } = clientRecord;

  if (client.clientType === "public") {
    if (authentication.method !== "none") {
      await recordAuthDecision({
        organizationId,
        action: "auth_decision.client_auth_failed",
        clientId: client.clientId,
        outcome: "deny",
        reason: "public_client_sent_credentials",
        authMethod: authentication.method,
      });
      return { ok: false, response: invalidClient(false, endpoint) };
    }
  } else if (authentication.method === "private_key_jwt") {
    if (
      !client.clientPublicJwk ||
      !(await verifyClientAssertion(
        authentication.assertion,
        client.clientId,
        client.clientPublicJwk,
        `${resolveIssuer(request.url)}/oauth2/${endpoint}`,
      ))
    ) {
      await recordAuthDecision({
        organizationId,
        action: "auth_decision.client_auth_failed",
        clientId: client.clientId,
        outcome: "deny",
        reason: client.clientPublicJwk ? "private_key_jwt_invalid" : "private_key_jwt_not_configured",
        authMethod: "private_key_jwt",
      });
      return { ok: false, response: invalidClient(false, endpoint) };
    }
  } else if (
    client.clientPublicJwk !== null ||
    !hasAuthenticatedClient(client, authentication) ||
    !(client.clientSecretHash.startsWith("sha256$")
      ? await verifyClientSecretHash(authentication.clientSecret, client.clientSecretHash)
      : await verifyPassword(authentication.clientSecret, client.clientSecretHash))
  ) {
    const reason =
      client.clientPublicJwk !== null
        ? "client_secret_disabled_by_jwk"
        : !hasAuthenticatedClient(client, authentication)
          ? "client_secret_missing"
          : "client_secret_invalid";
    await recordAuthDecision({
      organizationId,
      action: "auth_decision.client_auth_failed",
      clientId: client.clientId,
      outcome: "deny",
      reason,
      authMethod: authentication.method,
    });
    return {
      ok: false,
      response: invalidClient(authentication.method === "client_secret_basic", endpoint),
    };
  }

  return { ok: true, client, organizationId };
}
