import type { AstroIntegration } from "astro";

import { flagAtSetup } from "../../lib/server/node-flags.ts";

const mcpServerPageRoute = "/developers/mcp";

export function mcpRoutes({ api }: { api: boolean }): AstroIntegration {
  return {
    name: "mcp-routes",
    hooks: {
      "astro:config:setup": (options) => {
        if (options.command === "dev") {
          options.injectRoute({
            pattern: "/mcp-catalogue.json",
            entrypoint: "./src/features/mcp/catalogue-route.ts",
          });
        }

        if (!api || !flagAtSetup("PUBLIC_ASK_ENABLED", options)) return;

        options.injectRoute({
          pattern: mcpServerPageRoute,
          entrypoint: "./src/features/mcp/mcp-page.astro",
        });
      },
    },
  };
}
