import type { JWK } from "jose";
import { exportJWK, generateKeyPair, importJWK } from "jose";
import * as v from "valibot";
import { env } from "void/env";
import { devJwkStore } from "./kv-stores";

const JwkObjectSchema = v.record(v.string(), v.unknown());

let cachedKeyPair:
  | {
      kid: string;
      privateKey: CryptoKey | Uint8Array;
      publicJwk: JWK;
    }
  | undefined;

export async function getSigningKeyMaterial() {
  if (cachedKeyPair) {
    return cachedKeyPair;
  }

  let privateJwk: JWK | undefined;
  let kid = "authforest-key-1";

  const configured = env.OIDC_JWK_PRIVATE;
  if (configured) {
    const raw: unknown = JSON.parse(configured);
    const parsed = v.parse(JwkObjectSchema, raw);
    const jwk: JWK = { ...parsed };
    privateJwk = jwk;
    const jwkKid = typeof jwk.kid === "string" && jwk.kid.length > 0 ? jwk.kid : undefined;
    const configuredKid = env.OIDC_JWK_KID?.trim();
    if (jwkKid && configuredKid && jwkKid !== configuredKid) {
      throw new Error("OIDC_JWK_KID must match the key ID in OIDC_JWK_PRIVATE");
    }
    kid = jwkKid ?? configuredKid ?? kid;
  } else {
    if (!import.meta.env.DEV) {
      throw new Error("OIDC_JWK_PRIVATE must be configured for production signing");
    }

    const stored = await devJwkStore.get("active");
    if (stored) {
      privateJwk = stored.privateJwk;
      kid = stored.kid;
    } else {
      const generated = await generateKeyPair("RS256", { modulusLength: 2048, extractable: true });
      const exported = await exportJWK(generated.privateKey);
      kid = `af-${crypto.randomUUID().slice(0, 8)}`;
      exported.kid = kid;
      exported.alg = "RS256";
      exported.use = "sig";
      privateJwk = exported;
      await devJwkStore.put("active", { privateJwk: exported, kid });
    }
  }

  const privateKey = await importJWK(privateJwk, "RS256");
  const { d: _d, p: _p, q: _q, dp: _dp, dq: _dq, qi: _qi, oth: _oth, ...pubFields } = privateJwk;
  const publicJwk: JWK = {
    ...pubFields,
    kty: privateJwk.kty ?? "RSA",
    use: "sig",
    alg: "RS256",
    kid,
  };

  cachedKeyPair = {
    kid,
    privateKey,
    publicJwk,
  };
  return cachedKeyPair;
}

export async function getPublicJwks(): Promise<{ keys: Array<JWK> }> {
  const { publicJwk } = await getSigningKeyMaterial();
  return { keys: [publicJwk] };
}
