import type { AstroIntegration } from "astro";

import { readdir, readFile, writeFile } from "node:fs/promises";

type Convert = (html: string) => Promise<string>;

type PagePolicy = {
  headerName: string;
  policyForPages: (pages: string[]) => Promise<string>;
};

export async function writeStaticContentSecurityPolicy(
  outDir: URL,
  { headerName, policyForPages }: PagePolicy,
): Promise<void> {
  const headersUrl = new URL("_headers", outDir);
  const blocks = (await readFile(headersUrl, "utf8")).split("\n\n");
  const index = blocks.findIndex((block) => block.startsWith("/*\n"));
  if (index === -1) throw new Error("The built _headers file has no /* block for the CSP");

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

export async function writeHomeMarkdown(outDir: URL, convert: Convert): Promise<void> {
  const html = await readFile(new URL("index.html", outDir), "utf8");

  await writeFile(new URL("index.md", outDir), await convert(html));
}

export function staticHomepage(convert: Convert, pagePolicy: PagePolicy): AstroIntegration {
  return {
    name: "static-homepage",
    hooks: {
      "astro:config:setup": ({ injectRoute }) => {
        injectRoute({
          pattern: "/_headers",
          entrypoint: "./src/features/discovery/static-headers.ts",
          prerender: true,
        });
      },
      "astro:build:done": async ({ dir }) => {
        await writeHomeMarkdown(dir, convert);
        await writeStaticContentSecurityPolicy(dir, pagePolicy);
      },
    },
  };
}
