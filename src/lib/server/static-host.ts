import type { AstroIntegration } from "astro";

import { readdir, readFile, rename, rm, writeFile } from "node:fs/promises";

type PolicyForPages = (pages: string[]) => Promise<string>;

const prerenderedErrorPages = ["src/pages/404.astro", "src/pages/500.astro"];

const notFoundFile = "not_found.html";

const droppedFiles = ["500.html", "_headers", "_redirects", ".well-known/api-catalog"];

export const frameBuster =
  'if(window.top!==window.self){document.documentElement.style.display="none";try{window.top.location.replace(window.location.href)}catch{}}';

const frameBusterTag = `<script>${frameBuster}</script>`;

export function metaPolicy(headerPolicy: string, connectSources: readonly string[] = []): string {
  return headerPolicy
    .split("; ")
    .filter((directive) => !directive.startsWith("frame-ancestors"))
    .map((directive) =>
      directive.startsWith("connect-src ") ? [directive, ...connectSources].join(" ") : directive,
    )
    .join("; ");
}

export function withPagePolicy(html: string, policy: string): string {
  const [doctype = ""] = /^\s*<!doctype html>/i.exec(html) ?? [];

  return `${doctype}<meta http-equiv="Content-Security-Policy" content="${policy}">${frameBusterTag}${html.slice(doctype.length)}`;
}

export function staticHost(
  policyForPages: PolicyForPages,
  { connectSources = [] }: { connectSources?: readonly string[] } = {},
): AstroIntegration {
  return {
    name: "static-host",
    hooks: {
      "astro:route:setup": ({ route }) => {
        if (prerenderedErrorPages.some((page) => route.component.endsWith(page))) {
          route.prerender = true;
        }
      },
      "astro:build:done": async ({ dir }) => {
        await Promise.all(droppedFiles.map((file) => rm(new URL(file, dir), { force: true })));
        await rename(new URL("404.html", dir), new URL(notFoundFile, dir));

        const entries = (await readdir(dir, { recursive: true })).filter((entry) =>
          entry.endsWith(".html"),
        );
        const pages = await Promise.all(
          entries.map(async (entry) => ({
            entry,
            html: await readFile(new URL(entry, dir), "utf8"),
          })),
        );
        const policy = metaPolicy(
          await policyForPages([...pages.map(({ html }) => html), frameBusterTag]),
          connectSources,
        );

        await Promise.all(
          pages.map(({ entry, html }) =>
            writeFile(new URL(entry, dir), withPagePolicy(html, policy)),
          ),
        );
      },
    },
  };
}
