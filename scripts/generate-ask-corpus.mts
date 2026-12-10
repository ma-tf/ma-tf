import type { AskTagFile, CorpusPage } from "@features/ask/corpus/types";
import type { McpResource } from "@features/mcp/catalogue";

import { buildCorpus, corpusStatus } from "@features/ask/corpus";
import {
  askTagsPath,
  catalogueOutputPath,
  corpusOutputPath,
  corpusSourceHash,
} from "@features/ask/corpus/hash";
import { htmlToMarkdown } from "@features/discovery/html-markdown";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

import { startDevServer } from "@/scripts/dev-server.mts";

const renderOnlyAskKeys = {
  TYPESAFE_API_KEY: "render-only",
  OPENAI_API_KEY: "render-only",
};

for (const [name, value] of Object.entries(renderOnlyAskKeys)) {
  process.env[name] ??= value;
}

process.env.PUBLIC_PRIVACY_MODE = "false";

async function readStoredHash(path: string): Promise<string | undefined> {
  try {
    const stored = JSON.parse(await readFile(path, "utf8")) as { sourceHash?: unknown };

    return typeof stored.sourceHash === "string" ? stored.sourceHash : undefined;
  } catch {
    return undefined;
  }
}

export async function hasResourceCatalogue(path = catalogueOutputPath): Promise<boolean> {
  try {
    const stored = JSON.parse(await readFile(path, "utf8")) as {
      resources?: unknown;
    };

    return Array.isArray(stored.resources) && stored.resources.length > 0;
  } catch {
    return false;
  }
}

export function pageTitle(markdown: string, url: string): string {
  const pathname = new URL(url).pathname;

  if (pathname.startsWith("/vignettes/")) {
    const slug = pathname.split("/").at(-1);
    if (!slug) throw new Error(`Vignette URL has no slug: ${url}`);

    return slug
      .split("-")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  }

  const frontmatter = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];
  const titleLine = frontmatter?.match(/^title: ("(?:\\.|[^"\\])*")$/m)?.[1];
  if (!titleLine) throw new Error(`Markdown twin has no title for ${url}`);

  const decoded: unknown = JSON.parse(titleLine);
  if (typeof decoded !== "string") {
    throw new Error(`Markdown twin has an invalid title for ${url}`);
  }

  return decoded.replace(/ \| [^|]+$/, "");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const forced = process.argv.includes("--force") || process.env.ASK_CORPUS_FORCE === "1";
  const check = process.argv.includes("--check");
  const sourceHash = await corpusSourceHash();
  const stored = {
    corpusHash: await readStoredHash(corpusOutputPath),
    resourcesHash: await readStoredHash(catalogueOutputPath),
    hasResources: await hasResourceCatalogue(),
  };
  const current = corpusStatus(sourceHash, stored).state === "current";

  if (check && !current) {
    console.error(
      "Generated Ask corpus and MCP catalogue are stale; run `vp run generate:ask-corpus` and commit the result.",
    );
    process.exitCode = 1;
  } else if (check) {
    console.log("Ask corpus and MCP catalogue are up to date.");
  } else if (!forced && current) {
    console.log("Ask corpus is up to date; skipping generation.");
  } else {
    const server = await startDevServer();

    try {
      const entities = {
        "&amp;": "&",
        "&lt;": "<",
        "&gt;": ">",
        "&quot;": '"',
        "&apos;": "'",
      };
      const locations =
        (await server.sitemap())
          .match(/<loc>[^<]+<\/loc>/g)
          ?.map((location) =>
            location
              .slice(5, -6)
              .replace(
                /&(amp|lt|gt|quot|apos);/g,
                (entity) => entities[entity as keyof typeof entities],
              ),
          ) ?? [];
      if (locations.length === 0) throw new Error("The sitemap contained no published pages");

      const firstLocation = locations.at(0);
      if (!firstLocation) throw new Error("The sitemap contained no published pages");

      const canonicalOrigin = new URL(firstLocation).origin;
      const paths = [
        ...new Set(
          locations
            .map((location) => new URL(location).pathname)
            .filter((path) => !path.startsWith("/tags/"))
            .map((path) => path.replace(/\/+$/, "") || "/"),
        ),
      ];
      const pages = await Promise.all(
        paths.map(async (path): Promise<CorpusPage> => {
          const localUrl = new URL(path, server.origin);
          const response = await fetch(localUrl, {
            headers: { Accept: "text/markdown" },
            signal: AbortSignal.timeout(30_000),
          });

          if (!response.ok) throw new Error(`Could not render published page ${localUrl.href}`);
          const contentType = response.headers.get("Content-Type") ?? "";
          const body = await response.text();
          const content = contentType.startsWith("text/markdown")
            ? body
            : contentType.startsWith("text/html")
              ? await htmlToMarkdown(body)
              : null;
          if (content === null) {
            throw new Error(`Could not render published page ${localUrl.href} as Markdown`);
          }
          const url = new URL(path, canonicalOrigin).href;

          return { url, title: pageTitle(content, url), content };
        }),
      );

      const catalogueResponse = await fetch(new URL("/mcp-catalogue.json", server.origin), {
        signal: AbortSignal.timeout(30_000),
      });
      if (!catalogueResponse.ok) throw new Error("Could not read the MCP catalogue metadata");

      const cataloguePayload = (await catalogueResponse.json()) as { resources?: unknown };
      if (!Array.isArray(cataloguePayload.resources)) {
        throw new Error("The MCP catalogue metadata had no resources");
      }

      let tags: AskTagFile | undefined;
      try {
        tags = JSON.parse(await readFile(askTagsPath, "utf8")) as AskTagFile;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }

      const result = await buildCorpus({
        pages,
        resources: cataloguePayload.resources as McpResource[],
        tags,
        sourceHash,
        fetchBody: async (uri) => {
          const resourceUrl = new URL(new URL(uri).pathname, server.origin);
          const resourceResponse = await fetch(resourceUrl, {
            headers: new URL(uri).pathname.endsWith("/llms.txt") ? {} : { Accept: "text/markdown" },
            signal: AbortSignal.timeout(30_000),
          });

          if (!resourceResponse.ok) throw new Error(`Could not read the MCP resource ${uri}`);

          const resourceBody = await resourceResponse.text();

          return (resourceResponse.headers.get("Content-Type") ?? "").startsWith("text/html")
            ? htmlToMarkdown(resourceBody)
            : resourceBody;
        },
      });

      await writeFile(corpusOutputPath, `${JSON.stringify(result.corpus, null, 2)}\n`);
      console.log(`Generated Ask corpus with ${result.corpus.pages.length} published pages.`);

      await writeFile(catalogueOutputPath, `${JSON.stringify(result.catalogue, null, 2)}\n`);
      console.log(`Generated MCP catalogue with ${result.catalogue.resources.length} resources.`);
    } finally {
      await server.stop();
    }
  }
}
