import type { AstroIntegration } from "astro";

import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";

export function privacyModeIn(mode: string, root: string): boolean {
  return loadEnv(mode, root, "PUBLIC_").PUBLIC_PRIVACY_MODE === "true";
}

export function cvRoutes(): AstroIntegration {
  return {
    name: "cv-routes",
    hooks: {
      "astro:config:setup": ({ command, config, injectRoute }) => {
        const mode = command === "dev" ? "development" : "production";
        if (privacyModeIn(mode, fileURLToPath(config.root))) return;

        injectRoute({ pattern: "/cv", entrypoint: "./src/features/cv/cv-page.astro" });
        injectRoute({ pattern: "/cv/llms.txt", entrypoint: "./src/features/cv/cv-guide.ts" });
      },
    },
  };
}
