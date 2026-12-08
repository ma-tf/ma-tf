import type { APIContext, APIRoute } from "astro";

import { siteUrl } from "@features/discovery/catalog";
import { buildSitemap } from "@features/discovery/documents/sitemap";
import { getPageEntries } from "@features/discovery/page-entries-source";

export const GET = (async (context: APIContext) => {
  const site = context.site ?? new URL(siteUrl);

  const inventory = await getPageEntries();

  const body = buildSitemap(inventory, site);

  return new Response(body, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}) satisfies APIRoute;
