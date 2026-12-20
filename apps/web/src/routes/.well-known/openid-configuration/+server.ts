import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { resolveIssuer } from "#server/auth-helpers";
import { buildOpenIdConfiguration } from "#server/oidc-metadata";

export const GET: RequestHandler = ({ url }) => {
  const metadata = buildOpenIdConfiguration(resolveIssuer(url.toString()));

  return json(metadata, {
    headers: {
      "cache-control": "public, max-age=300",
    },
  });
};
