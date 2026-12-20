import type { RequestHandler } from "./$types";
import { getPublicJwks } from "#server/crypto";

export const GET: RequestHandler = async () =>
  Response.json(await getPublicJwks(), {
    headers: {
      "cache-control": "public, max-age=300",
    },
  });
