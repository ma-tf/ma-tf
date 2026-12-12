import type { AstroIntegration } from "astro";

import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";

export const mcpServerPageRoute = "/developers/mcp";

export function mcpRoutes(): AstroIntegration {
  return {
    name: "mcp-routes",
    hooks: {
      "astro:config:setup": ({ command, config, injectRoute }) => {
        const mode = command === "dev" ? "development" : "production";
        const env = loadEnv(mode, fileURLToPath(config.root), "PUBLIC_");
        if (env.PUBLIC_ASK_ENABLED !== "true") return;

        injectRoute({
          pattern: mcpServerPageRoute,
          entrypoint: "./src/features/mcp/mcp-page.astro",
        });
      },
    },
  };
}
