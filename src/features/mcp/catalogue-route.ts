import type { APIRoute } from "astro";

import { listResourceMetadata } from "@features/mcp/catalogue";

export const prerender = false;

export const GET = (async () =>
  Response.json({ resources: await listResourceMetadata() })) satisfies APIRoute;
