import { json } from "@sveltejs/kit";
import type { RequestHandler } from "./$types";
import { getPublicJwks } from "#server/crypto";

export const GET: RequestHandler = async () =>
  json(await getPublicJwks(), {
    headers: {
      "cache-control": "public, max-age=300",
    },
  });
