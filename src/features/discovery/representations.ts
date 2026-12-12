import { apiPaths } from "../../lib/server/api-paths.ts";
import { vignettesPath } from "../vignettes/vignettes-redirect.ts";

type CatalogueEntry = { path: string; type: string };

type Representations =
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

type Rule = (pathname: string, catalogued: ReadonlyMap<string, string>) => Representations | false;

const rules: readonly Rule[] = [
  (pathname) => apiPaths.has(pathname) && { kind: "api", tier: "function" },
  (pathname) => redirectSources.includes(pathname) && { kind: "redirect", tier: "static" },
  (pathname, catalogued) => {
    const type = catalogued.get(pathname);

    return (
      type !== undefined && {
        kind: "resource",
        tier: "static",
        mediaType:
          type.startsWith("text/") || /[+/]xml$/.test(type) ? `${type}; charset=utf-8` : type,
        twin: twinPathOf(pathname),
      }
    );
  },
  (pathname) =>
    agentSkillArtifact.test(pathname) && {
      kind: "resource",
      tier: "static",
      mediaType: markdownMediaType,
    },
  (pathname, catalogued) => {
    if (!pathname.endsWith(".md")) return false;
    const of = pathname === "/index.md" ? "/" : pathname.slice(0, -".md".length) || "/";

    return {
      kind: "twin",
      tier: catalogued.has(of) ? "function" : "static",
      of,
      mediaType: markdownMediaType,
    };
  },
  (pathname) => pathname.startsWith("/.well-known/") && { kind: "resource", tier: "static" },
  (pathname) => pathname.includes(".") && { kind: "asset", tier: "static" },
  (pathname) => pathname.startsWith(apiNamespace) && { kind: "api", tier: "function" },
];

export function representationMap(catalogue: readonly CatalogueEntry[]) {
  const catalogued = new Map(catalogue.map(({ path, type }) => [path, type]));

  return function representationsOf(pathname: string): Representations {
    for (const rule of rules) {
      const representation = rule(pathname, catalogued);
      if (representation) return representation;
    }

    return { kind: "page", tier: "edge", twin: twinPathOf(pathname) };
  };
}
