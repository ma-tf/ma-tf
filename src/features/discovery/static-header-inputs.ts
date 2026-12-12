import type { StaticHeaderInputs } from "@features/discovery/static-headers";
import type { APIRoute } from "astro";

import { linkHeader, resources } from "@features/discovery/catalog";
import { securityHeaders } from "@lib/server/request-pipeline";

export function staticHeaderInputs(): StaticHeaderInputs {
  return {
    security: securityHeaders,
    linkHeader,
    resources: resources.map(({ path, type }) => ({ path, type })),
  };
}

export const GET = (() => Response.json(staticHeaderInputs())) satisfies APIRoute;
