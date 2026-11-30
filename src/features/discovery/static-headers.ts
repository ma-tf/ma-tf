import type { APIRoute } from "astro";

import { linkHeader } from "@features/discovery/catalog";
import { securityHeaders } from "@lib/server/request-pipeline";

const homepageHeaders = [`Link: ${linkHeader}`, "Vary: Accept"];

const headersByPath = {
  "/*": Object.entries(securityHeaders).map(([name, value]) => `${name}: ${value}`),
  "/": homepageHeaders,
  "/index.md": ["Content-Type: text/markdown; charset=utf-8", ...homepageHeaders],
};

export function buildStaticHeaders(): string {
  return Object.entries(headersByPath)
    .map(([path, headers]) => [path, ...headers.map((header) => `  ${header}`), ""].join("\n"))
    .join("\n");
}

export const GET = (() => new Response(buildStaticHeaders())) satisfies APIRoute;
