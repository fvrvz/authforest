import { kv } from "void/kv";

export interface StoredJwkMaterial {
  readonly privateJwk: JsonWebKey;
  readonly kid: string;
}

export const devJwkStore = kv.map<StoredJwkMaterial>("oidc:jwk");
