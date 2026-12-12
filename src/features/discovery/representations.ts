import { apiPaths } from "../../lib/server/api-paths.ts";
import { vignettesPath } from "../vignettes/vignettes-redirect.ts";

type CatalogueEntry = { path: string; type: string };

export type Representations =
  | { kind: "page"; tier: "edge"; twin: string }
  | { kind: "twin"; tier: "static" | "function"; of: string; mediaType: string }
  | { kind: "resource"; tier: "static"; mediaType?: string; twin?: string }
  | { kind: "api"; tier: "function" }
  | { kind: "redirect"; tier: "static" }
  | { kind: "asset"; tier: "static" };

export const markdownMediaType = "text/markdown; charset=utf-8";

const redirectSources: readonly string[] = [vignettesPath];

const apiNamespace = "/api/";

const agentSkillArtifact = /^\/\.well-known\/agent-skills\/[^/]+\/SKILL\.md$/;

export const edgeExcludedPaths: readonly string[] = [
  ...apiPaths,
  `${apiNamespace}*`,
  ...redirectSources,
  "/*.*",
];

function twinPathOf(path: string): string {
  return `${path.replace(/\/+$/, "") || "/index"}.md`;
}

export function representationMap(catalogue: readonly CatalogueEntry[]) {
  const catalogued = new Map(catalogue.map(({ path, type }) => [path, type]));

  return function representationsOf(pathname: string): Representations {
    if (apiPaths.has(pathname)) return { kind: "api", tier: "function" };
    if (redirectSources.includes(pathname)) return { kind: "redirect", tier: "static" };

    const type = catalogued.get(pathname);
    if (type) {
      return {
        kind: "resource",
        tier: "static",
        mediaType:
          type.startsWith("text/") || /[+/]xml$/.test(type) ? `${type}; charset=utf-8` : type,
        twin: twinPathOf(pathname),
      };
    }

    if (agentSkillArtifact.test(pathname)) {
      return { kind: "resource", tier: "static", mediaType: markdownMediaType };
    }

    if (pathname.endsWith(".md")) {
      const of = pathname === "/index.md" ? "/" : pathname.slice(0, -".md".length) || "/";

      return {
        kind: "twin",
        tier: catalogued.has(of) ? "function" : "static",
        of,
        mediaType: markdownMediaType,
      };
    }

    if (pathname.startsWith("/.well-known/")) return { kind: "resource", tier: "static" };
    if (pathname.includes(".")) return { kind: "asset", tier: "static" };
    if (pathname.startsWith(apiNamespace)) return { kind: "api", tier: "function" };

    return { kind: "page", tier: "edge", twin: twinPathOf(pathname) };
  };
}
