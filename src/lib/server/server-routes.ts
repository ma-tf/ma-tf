import type { AstroIntegration } from "astro";

export const serverRouteEntrypoints: Readonly<Record<string, string>> = {
  "/ask": "./src/features/ask/ask-route.ts",
  "/mcp": "./src/features/mcp/mcp-endpoint.ts",
  "/api/hits": "./src/features/hits/hits-route.ts",
  "/api/presence": "./src/features/presence/presence-route.ts",
  "/.well-known/mcp": "./src/features/mcp/mcp-manifest-route.ts",
};

export function serverRoutes(): AstroIntegration {
  return {
    name: "server-routes",
    hooks: {
      "astro:config:setup": ({ injectRoute }) => {
        for (const [pattern, entrypoint] of Object.entries(serverRouteEntrypoints)) {
          injectRoute({ pattern, entrypoint });
        }
      },
    },
  };
}
