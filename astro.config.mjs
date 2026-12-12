import { unified } from "@astrojs/markdown-remark";
import mdx from "@astrojs/mdx";
import netlify from "@astrojs/netlify";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, envField } from "astro/config";
import { execSync } from "node:child_process";

import vignettes from "./src/content/vignettes.json" with { type: "json" };
import { cvRoutes } from "./src/features/cv/routes.ts";
import { htmlToMarkdown } from "./src/features/discovery/html-markdown.ts";
import { staticOutput } from "./src/features/discovery/static-output.ts";
import { mcpRoutes } from "./src/features/mcp/routes.ts";
import { remarkPostBirdBreak } from "./src/features/posts/remark-post-bird-break.ts";
import { vignettesRedirect } from "./src/features/vignettes/vignettes-redirect.ts";
import { cspHeaderName, policyForPages } from "./src/lib/server/content-security-policy.ts";
import { serverRoutes } from "./src/lib/server/server-routes.ts";
import { staticHost } from "./src/lib/server/static-host.ts";
import { remarkReadingTime } from "./src/remark-reading-time.mjs";

function git(command) {
  try {
    return (
      execSync(command, { stdio: ["ignore", "pipe", "ignore"] })
        .toString()
        .trim() || undefined
    );
  } catch {
    return undefined;
  }
}

const siteVersion =
  git("git describe --tags --exact-match") ??
  process.env.COMMIT_REF?.slice(0, 7) ??
  git("git rev-parse --short HEAD") ??
  "dev";

export function siteConfig({ apiOrigin, siteHost = "m4t.tf", outDir = "./dist" }) {
  const server = apiOrigin === "";

  return defineConfig({
    site: "https://m4t.tf",
    output: "static",
    trailingSlash: "never",
    outDir,
    build: {
      format: "file",
    },
    redirects: vignettesRedirect(vignettes),
    adapter: server
      ? netlify({
          devFeatures: {
            environmentVariables: false,
            edgeFunctions: false,
          },
        })
      : undefined,
    env: {
      schema: {
        TYPESAFE_API_KEY: envField.string({ context: "server", access: "secret" }),
        OPENAI_API_KEY: envField.string({ context: "server", access: "secret" }),
      },
    },
    markdown: {
      processor: unified({ remarkPlugins: [remarkReadingTime, remarkPostBirdBreak] }),
      shikiConfig: {
        themes: { light: "github-light", dark: "github-dark" },
        defaultColor: false,
      },
    },
    integrations: [
      react(),
      mdx(),
      cvRoutes(),
      mcpRoutes({ api: apiOrigin !== null }),
      ...(server
        ? [
            serverRoutes(),
            staticOutput(htmlToMarkdown, { headerName: cspHeaderName, policyForPages }),
          ]
        : [
            staticOutput(htmlToMarkdown),
            staticHost(policyForPages, { connectSources: apiOrigin ? [apiOrigin] : [] }),
          ]),
    ],
    vite: {
      define: {
        __SITE_VERSION__: JSON.stringify(siteVersion),
        __API_ORIGIN__: JSON.stringify(apiOrigin),
        __SITE_HOST__: JSON.stringify(siteHost),
      },
      plugins: [tailwindcss()],
      server: {
        allowedHosts: [".ts.net"],
        // The cursor relay's local Durable Object state is written here and would reload open pages.
        watch: { ignored: ["**/.wrangler/**"] },
      },
      build: {
        chunkSizeWarningLimit: 570,
        rolldownOptions: {
          output: {
            // Neocities rejects a path with "..", which a catch-all route's chunk name has.
            sanitizeFileName: (name) =>
              name
                .replace(/[\u0000-\u001F"#$%&*+,:;<=>?[\]^`{|}\u007F]/g, "_")
                .replace(/\.{2,}/g, "_"),
            codeSplitting: {
              groups: [{ name: "hls", test: /node_modules\/hls\.js/ }],
            },
          },
        },
      },
    },
  });
}

export default siteConfig({ apiOrigin: "" });
