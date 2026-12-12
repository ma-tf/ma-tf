import type { AstroIntegration, IntegrationResolvedRoute } from "astro";

import { readdir, readFile, writeFile } from "node:fs/promises";

import { representationMap } from "../discovery/representations.ts";

type Convert = (html: string) => Promise<string>;

type PagePolicy = {
  headerName: string;
  policyForPages: (pages: string[]) => Promise<string>;
};

type BuiltRoute = Pick<IntegrationResolvedRoute, "pattern" | "type" | "isPrerendered">;

const errorPagePatterns = new Set(["/404", "/500"]);

const representationsOf = representationMap([]);

function headerBlockIndex(blocks: readonly string[], path: string): number {
  const index = blocks.findIndex((block) => block.startsWith(`${path}\n`));
  if (index === -1) throw new Error(`The built _headers file has no ${path} block`);

  return index;
}

export async function writeStaticContentSecurityPolicy(
  outDir: URL,
  { headerName, policyForPages }: PagePolicy,
): Promise<void> {
  const headersUrl = new URL("_headers", outDir);
  const blocks = (await readFile(headersUrl, "utf8")).split("\n\n");
  const index = headerBlockIndex(blocks, "/*");

  const entries = await readdir(outDir, { recursive: true });
  const pages = await Promise.all(
    entries
      .filter((entry) => entry.endsWith(".html"))
      .map((page) => readFile(new URL(page, outDir), "utf8")),
  );
  const policy = await policyForPages(pages);
  blocks[index] = `${blocks[index]?.trimEnd()}\n  ${headerName}: ${policy}`;

  await writeFile(headersUrl, blocks.join("\n\n"));
}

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

function headerLines(blocks: readonly string[], path: string): string[] {
  return (blocks[headerBlockIndex(blocks, path)] ?? "").trimEnd().split("\n").slice(1);
}

export async function writeMarkdownTwins(
  outDir: URL,
  pages: readonly URL[],
  convert: Convert,
): Promise<void> {
  const written = await Promise.all(
    pages.map(async (page) => {
      const stem = page.href.slice(outDir.href.length, -".html".length);
      const pagePath = `/${stem.replace(/(^|\/)index$/, "")}`;
      const representations = representationsOf(pagePath);
      if (representations.kind !== "page") {
        throw new Error(`The built page ${pagePath} maps to a ${representations.kind}, not a page`);
      }
      const twinPath = representations.twin;
      await writeFile(new URL(`.${twinPath}`, outDir), await convert(await readFile(page, "utf8")));

      return { pagePath, twinPath };
    }),
  );

  const headersUrl = new URL("_headers", outDir);
  const headers = await readFile(headersUrl, "utf8");
  const blocks = headers.split("\n\n");
  const pageHeaders = headerLines(blocks, "/");
  const twinHeaders = headerLines(blocks, "/index.md");
  const added = written
    .filter(({ pagePath }) => pagePath !== "/")
    .flatMap(({ pagePath, twinPath }) => [
      [pagePath, ...pageHeaders],
      [twinPath, ...twinHeaders],
    ])
    .map((lines) => `${lines.join("\n")}\n`);

  await writeFile(headersUrl, [headers.trimEnd() + "\n", ...added].join("\n"));
}

export function staticOutput(convert: Convert, pagePolicy: PagePolicy): AstroIntegration {
  let routes: readonly BuiltRoute[] = [];

  return {
    name: "static-output",
    hooks: {
      "astro:config:setup": ({ injectRoute }) => {
        injectRoute({
          pattern: "/_headers",
          entrypoint: "./src/features/discovery/static-headers.ts",
          prerender: true,
        });
      },
      "astro:routes:resolved": (resolved) => {
        routes = resolved.routes;
      },
      "astro:build:done": async ({ dir, assets }) => {
        await writeMarkdownTwins(dir, markdownTwinSources(routes, assets), convert);
        await writeStaticContentSecurityPolicy(dir, pagePolicy);
      },
    },
  };
}
