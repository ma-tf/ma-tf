import type { AstroIntegration } from "astro";

import { flagAtSetup } from "../../lib/server/node-flags.ts";

export const mcpServerPageRoute = "/developers/mcp";

export function mcpRoutes(): AstroIntegration {
  return {
    name: "mcp-routes",
    hooks: {
      "astro:config:setup": (options) => {
        if (!flagAtSetup("PUBLIC_ASK_ENABLED", options)) return;

        options.injectRoute({
          pattern: mcpServerPageRoute,
          entrypoint: "./src/features/mcp/mcp-page.astro",
        });
      },
    },
  };
}
