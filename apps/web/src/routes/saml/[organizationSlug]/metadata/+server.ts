import { and, eq } from "drizzle-orm";
import { error } from "@sveltejs/kit";
import { db } from "void/db";
import { organizations } from "@schema";
import { buildSamlIdpMetadataXml } from "#server/services/saml-idp";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ params, url }) => {
  const organization = await db
    .select({ id: organizations.id, slug: organizations.slug })
    .from(organizations)
    .where(and(eq(organizations.slug, params.organizationSlug), eq(organizations.status, "active")))
    .get();

  if (!organization) {
    error(404, "Organization not found");
  }

  const base = `${url.origin}/saml/${encodeURIComponent(organization.slug)}`;
  const xml = buildSamlIdpMetadataXml({
    entityId: `${base}/metadata`,
    ssoUrl: `${base}/sso`,
  });

  return new Response(xml, {
    status: 200,
    headers: {
      "content-type": "application/samlmetadata+xml; charset=utf-8",
      "cache-control": "public, max-age=300",
    },
  });
};
