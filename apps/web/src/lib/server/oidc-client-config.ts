import * as v from "valibot";
import { RedirectUrisSchema } from "#schemas/oauth.schema";
import { isSafeRedirectUri } from "#server/oidc-authorize";

export function parseRegisteredUris(value: string): string[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  const result = v.safeParse(RedirectUrisSchema, parsed);
  if (!result.success || result.output.some((uri) => !isSafeRedirectUri(uri))) {
    return null;
  }
  return result.output;
}
