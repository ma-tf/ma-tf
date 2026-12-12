import { representationsOf, resources } from "@features/discovery/catalog";
import { agentSkillsBasePath } from "@features/discovery/documents/agent-skills";
import { edgeExcludedPaths, representationMap } from "@features/discovery/representations";
import { vignettesRedirect } from "@features/vignettes/vignettes-redirect";
import { apiPaths } from "@lib/server/api-paths";
import { describe, expect, it } from "vite-plus/test";

import markdownTwin, { config } from "@/netlify/edge-functions/markdown-twin";
import vignettes from "@/src/content/vignettes.json";

function edge(path: string, accept: string) {
  return markdownTwin(new Request(`https://m4t.tf${path}`, { headers: { Accept: accept } }));
}

const redirectSources = Object.keys(vignettesRedirect(vignettes));

describe("representation map", () => {
  it.each([
    ["/", "/index.md"],
    ["/about", "/about.md"],
    ["/about/", "/about.md"],
    ["/posts/a-post", "/posts/a-post.md"],
  ])("gives the page %s the twin %s", (page, twin) => {
    expect(representationsOf(page)).toEqual({ kind: "page", tier: "edge", twin });
  });

  it.each([
    ["/index.md", "/"],
    ["/about.md", "/about"],
    ["/posts/a-post.md", "/posts/a-post"],
    ["/.md", "/"],
  ])("serves the twin %s of %s from the static tier", (twin, of) => {
    expect(representationsOf(twin)).toEqual({
      kind: "twin",
      tier: "static",
      of,
      mediaType: "text/markdown; charset=utf-8",
    });
  });

  it.each(resources.map(({ path }) => path))(
    "serves the resource %s statically and its twin from the function",
    (path) => {
      const resource = representationsOf(path);
      expect(resource).toMatchObject({ kind: "resource", tier: "static", twin: `${path}.md` });
      expect(representationsOf(`${path}.md`)).toMatchObject({ kind: "twin", tier: "function" });
    },
  );

  it("declares each resource's catalogue media type, with a charset for text", () => {
    const representationsOf = representationMap([
      { path: "/.well-known/api-catalog", type: "application/linkset+json" },
      { path: "/llms.txt", type: "text/plain" },
      { path: "/sitemap.xml", type: "application/xml" },
    ]);

    expect(representationsOf("/.well-known/api-catalog")).toMatchObject({
      mediaType: "application/linkset+json",
    });
    expect(representationsOf("/llms.txt")).toMatchObject({
      mediaType: "text/plain; charset=utf-8",
    });
    expect(representationsOf("/sitemap.xml")).toMatchObject({
      mediaType: "application/xml; charset=utf-8",
    });
  });

  it("treats an agent skill artefact as a resource, not a twin", () => {
    expect(representationsOf(`${agentSkillsBasePath}/retrieve-site-content/SKILL.md`)).toEqual({
      kind: "resource",
      tier: "static",
      mediaType: "text/markdown; charset=utf-8",
    });
    expect(representationsOf(`${agentSkillsBasePath}/name/SKILL`).kind).toBe("resource");
  });

  it.each([...apiPaths])("hands the API path %s to the function", (path) => {
    expect(representationsOf(path)).toEqual({ kind: "api", tier: "function" });
  });

  it.each(["/api/unknown", "/api/hits/"])(
    "hands %s under the API namespace to the function",
    (path) => {
      expect(representationsOf(path)).toEqual({ kind: "api", tier: "function" });
    },
  );

  it.each(redirectSources)("leaves the config redirect %s to _redirects", (path) => {
    expect(representationsOf(path)).toEqual({ kind: "redirect", tier: "static" });
  });

  it.each(["/_astro/a.js", "/cv.pdf", "/favicon.svg"])("serves %s as an asset", (path) => {
    expect(representationsOf(path)).toEqual({ kind: "asset", tier: "static" });
  });
});

describe("markdown twin edge function", () => {
  it.each([
    ["/", "https://m4t.tf/index.md"],
    ["/about", "https://m4t.tf/about.md"],
    ["/posts/a-post?ref=x", "https://m4t.tf/posts/a-post.md"],
  ])("rewrites %s to its twin for a client that prefers markdown", (path, twin) => {
    expect(edge(path, "text/markdown")?.href).toBe(twin);
  });

  it("passes through a client that rates HTML higher", () => {
    expect(edge("/about", "text/html, text/markdown;q=0.5")).toBeUndefined();
    expect(new RegExp(config.header.accept).test("text/html,*/*;q=0.8")).toBe(false);
  });

  it("excludes the paths the map derives", () => {
    expect(config.excludedPath).toEqual(edgeExcludedPaths);
  });

  it.each([
    "/",
    "/about",
    "/posts/a-post",
    "/about.md",
    "/robots.txt",
    "/_astro/a.js",
    "/api/llms.txt",
    "/api/unknown",
    "/.well-known/mcp",
    `${agentSkillsBasePath}/retrieve-site-content/SKILL.md`,
    ...apiPaths,
    ...redirectSources,
    ...resources.flatMap(({ path }) => [path, `${path}.md`]),
  ])("runs for %s exactly when the map gives the edge tier", (path) => {
    const matches = (pattern: string) =>
      new URLPattern({ pathname: pattern }).test({ pathname: path });
    const edgeRuns = matches(config.path) && !config.excludedPath.some(matches);

    expect(edgeRuns).toBe(representationsOf(path).tier === "edge");
  });
});
