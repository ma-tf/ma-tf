import type { AstroIntegration, IntegrationResolvedRoute } from "astro";

import { readdir, readFile, rm, writeFile } from "node:fs/promises";

import type { StaticHeaderInputs } from "../discovery/static-headers.ts";

import { representationMap } from "../discovery/representations.ts";
import { staticHeaderInputsPath, staticHeaders } from "../discovery/static-headers.ts";

type Convert = (html: string) => Promise<string>;

type PagePolicy = {
  headerName: string;
  policyForPages: (pages: string[]) => Promise<string>;
};

type BuiltRoute = Pick<IntegrationResolvedRoute, "pattern" | "type" | "isPrerendered">;

const errorPagePatterns = new Set(["/404", "/500"]);

const representationsOf = representationMap([]);

export function markdownTwinSources(
  routes: readonly BuiltRoute[],
  assets: ReadonlyMap<string, URL[]>,
): URL[] {
  return routes
    .filter(
      ({ pattern, type, isPrerendered }) =>
        type === "page" && isPrerendered && !errorPagePatterns.has(pattern),
    )
    .flatMap(({ pattern }) => assets.get(pattern) ?? [])
    .filter(({ pathname }) => pathname.endsWith(".html"));
}

export async function writeMarkdownTwins(
  outDir: URL,
  pages: readonly URL[],
  convert: Convert,
): Promise<string[]> {
  const written = await Promise.all(
    pages.map(async (page) => {
      const stem = page.href.slice(outDir.href.length, -".html".length);
      const pagePath = `/${stem.replace(/(^|\/)index$/, "")}`;
      const representations = representationsOf(pagePath);
      if (representations.kind !== "page") {
        throw new Error(
          `The built page ${pagePath} is not a page in the representation map but a ${representations.kind}`,
        );
      }
      const twin = new URL(`.${representations.twin}`, outDir);
      await writeFile(twin, await convert(await readFile(page, "utf8")));

      return pagePath;
    }),
  );

  return written.toSorted((a, b) => a.localeCompare(b));
}

export function staticOutput(convert: Convert, pagePolicy?: PagePolicy): AstroIntegration {
  let routes: readonly BuiltRoute[] = [];

  return {
    name: "static-output",
    hooks: {
      "astro:config:setup": ({ injectRoute }) => {
        if (!pagePolicy) return;

        injectRoute({
          pattern: staticHeaderInputsPath,
          entrypoint: "./src/features/discovery/static-header-inputs.ts",
          prerender: true,
        });
      },
      "astro:routes:resolved": (resolved) => {
        routes = resolved.routes;
      },
      "astro:build:done": async ({ dir, assets }) => {
        const pages = await writeMarkdownTwins(dir, markdownTwinSources(routes, assets), convert);
        if (!pagePolicy) return;

        const inputsUrl = new URL(`.${staticHeaderInputsPath}`, dir);
        const inputs = JSON.parse(await readFile(inputsUrl, "utf8")) as StaticHeaderInputs;
        await rm(inputsUrl);

        const entries = await readdir(dir, { recursive: true });
        const html = await Promise.all(
          entries
            .filter((entry) => entry.endsWith(".html"))
            .map((entry) => readFile(new URL(entry, dir), "utf8")),
        );
        const csp = { name: pagePolicy.headerName, value: await pagePolicy.policyForPages(html) };

        await writeFile(new URL("_headers", dir), staticHeaders({ ...inputs, pages, csp }));
      },
    },
  };
}
