import { sql } from "drizzle-orm";
import { db } from "void/db";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async () => {
  try {
    await db.get(sql`SELECT 1 AS ok`);
    return Response.json(
      { status: "ok" },
      {
        status: 200,
        headers: { "cache-control": "no-store" },
      },
    );
  } catch {
    return Response.json(
      { status: "error" },
      {
        status: 503,
        headers: { "cache-control": "no-store" },
      },
    );
  }
};
