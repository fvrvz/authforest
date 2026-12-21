import { error } from "@sveltejs/kit";
import { getAdminOrganizations, getAdminSession } from "#server/admin-session";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ cookies, setHeaders }) => {
  setHeaders({ "cache-control": "private, no-store", "referrer-policy": "no-referrer" });
  const identity = await getAdminSession(cookies);
  if (!identity) error(401, "An administrator session is required");

  const organizations = await getAdminOrganizations(identity);
  return Response.json(
    organizations.map(({ name, slug }) => ({ name, slug })),
    { headers: { "cache-control": "private, no-store" } },
  );
};
