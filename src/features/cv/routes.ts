import type { AstroIntegration } from "astro";

import { flagAtSetup } from "../../lib/server/node-flags.ts";

export function cvRoutes(): AstroIntegration {
  return {
    name: "cv-routes",
    hooks: {
      "astro:config:setup": (options) => {
        if (flagAtSetup("PUBLIC_PRIVACY_MODE", options)) return;

        options.injectRoute({ pattern: "/cv", entrypoint: "./src/features/cv/cv-page.astro" });
        options.injectRoute({
          pattern: "/cv/llms.txt",
          entrypoint: "./src/features/cv/cv-guide.ts",
        });
      },
    },
  };
}
