import type { IntegrationResolvedRoute } from "astro";

import { linkHeader } from "@features/discovery/catalog";
import { htmlToMarkdown } from "@features/discovery/html-markdown";
import { buildStaticHeaders } from "@features/discovery/static-headers";
import {
  markdownTwinSources,
  writeMarkdownTwins,
  writeStaticContentSecurityPolicy,
} from "@features/discovery/static-output";
import { vignettesRedirect } from "@features/vignettes/vignettes-redirect";
import { apiPaths } from "@lib/server/api-paths";
import { securityHeaders } from "@lib/server/request-pipeline";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vite-plus/test";

import markdownTwin, { config } from "@/netlify/edge-functions/markdown-twin";
import vignettes from "@/src/content/vignettes.json";

function edge(path: string, accept: string) {
  return markdownTwin(new Request(`https://m4t.tf${path}`, { headers: { Accept: accept } }));
}

function edgeRuns(path: string): boolean {
  const matches = (pattern: string) =>
    new URLPattern({ pathname: pattern }).test({ pathname: path });

  return matches(config.path) && !config.excludedPath.some(matches);
}

function blockFor(headers: string, path: string): string | undefined {
  return headers.split("\n\n").find((candidate) => candidate.startsWith(`${path}\n`));
}

async function builtSite(pages: Record<string, string>): Promise<URL> {
  const outDir = await mkdtemp(join(tmpdir(), "markdown-twins-"));
  for (const [file, html] of Object.entries(pages)) {
    await mkdir(join(outDir, file, ".."), { recursive: true });
    await writeFile(join(outDir, file), html);
  }
  await writeFile(join(outDir, "_headers"), buildStaticHeaders());

  return pathToFileURL(outDir + sep);
}

const page = (title: string) =>
  `<html><head><title>${title}</title></head><body><h1>${title}</h1></body></html>`;

describe("markdown twin sources", () => {
  const outDir = new URL("file:///dist/");
  const file = (path: string) => new URL(path, outDir);
  const assets = new Map([
    ["/", [file("index.html")]],
    ["/about", [file("about.html")]],
    ["/posts/[...slug]", [file("posts/a.html"), file("posts/b.html")]],
    ["/robots.txt", [file("robots.txt")]],
    ["/old", [file("old.html")]],
    ["/404", [file("404.html")]],
  ]);
  const route = (
    pattern: string,
    type: IntegrationResolvedRoute["type"] = "page",
    isPrerendered = true,
  ) => ({
    pattern,
    type,
    isPrerendered,
  });

  it("takes the built HTML of every prerendered page", () => {
    const sources = markdownTwinSources(
      [route("/"), route("/about"), route("/posts/[...slug]")],
      assets,
    );

    expect(sources.map(String)).toEqual([
      "file:///dist/index.html",
      "file:///dist/about.html",
      "file:///dist/posts/a.html",
      "file:///dist/posts/b.html",
    ]);
  });

  it("skips endpoints, redirects, error pages and on-demand routes", () => {
    const sources = markdownTwinSources(
      [
        route("/robots.txt", "endpoint"),
        route("/old", "redirect"),
        route("/404"),
        route("/500"),
        route("/vignettes", "page", false),
      ],
      assets,
    );

    expect(sources).toEqual([]);
  });
});

describe("markdown twins", () => {
  it("writes a markdown twin beside each built page", async () => {
    const outDir = await builtSite({
      "index.html": page("Home"),
      "about.html": page("About"),
      "posts/a.html": page("A post"),
    });

    await writeMarkdownTwins(
      outDir,
      ["index.html", "about.html", "posts/a.html"].map((file) => new URL(file, outDir)),
      htmlToMarkdown,
    );

    expect(await readFile(new URL("index.md", outDir), "utf8")).toContain('title: "Home"');
    expect(await readFile(new URL("about.md", outDir), "utf8")).toContain("About");
    expect(await readFile(new URL("posts/a.md", outDir), "utf8")).toContain("A post");

    await rm(outDir, { recursive: true });
  });

  it("declares the twin's media type and the discovery headers for each page", async () => {
    const outDir = await builtSite({ "index.html": page("Home"), "posts/a.html": page("A") });

    await writeMarkdownTwins(
      outDir,
      ["index.html", "posts/a.html"].map((file) => new URL(file, outDir)),
      htmlToMarkdown,
    );

    const headers = await readFile(new URL("_headers", outDir), "utf8");
    for (const path of ["/", "/index.md", "/posts/a", "/posts/a.md"]) {
      const block = blockFor(headers, path);
      expect(block).toContain(`  Link: ${linkHeader}\n`);
      expect(block).toContain("  Vary: Accept");
    }
    expect(blockFor(headers, "/posts/a.md")).toContain(
      "  Content-Type: text/markdown; charset=utf-8",
    );
    expect(blockFor(headers, "/posts/a")).not.toContain("Content-Type");
    expect(headers.match(/^\/\n/gm)).toHaveLength(1);

    await rm(outDir, { recursive: true });
  });

  it("names an index page's twin as the edge function does", async () => {
    const outDir = await builtSite({ "index.html": page("Home"), "foo/index.html": page("Foo") });

    await writeMarkdownTwins(
      outDir,
      ["index.html", "foo/index.html"].map((file) => new URL(file, outDir)),
      htmlToMarkdown,
    );

    expect(await readFile(new URL("foo.md", outDir), "utf8")).toContain("Foo");
    expect(blockFor(await readFile(new URL("_headers", outDir), "utf8"), "/foo.md")).toContain(
      "  Content-Type: text/markdown; charset=utf-8",
    );
    expect(edge("/foo", "text/markdown")?.pathname).toBe("/foo.md");

    await rm(outDir, { recursive: true });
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
  });

  it("runs only for page requests that name markdown", () => {
    expect(edgeRuns("/about")).toBe(true);
    for (const path of ["/api/llms.txt", "/_astro/a.js", "/about.md", "/robots.txt"]) {
      expect(edgeRuns(path)).toBe(false);
    }
    expect(new RegExp(config.header.accept).test("text/html,*/*;q=0.8")).toBe(false);
  });

  it.each([...apiPaths])("leaves the API path %s to the middleware", (path) => {
    expect(edgeRuns(path)).toBe(false);
  });

  it.each(Object.keys(vignettesRedirect(vignettes)))(
    "leaves the config redirect %s to _redirects",
    (path) => {
      expect(edgeRuns(path)).toBe(false);
    },
  );
});

describe("static headers", () => {
  it.each(["/", "/index.md"])("declares the discovery headers for %s", (path) => {
    const block = blockFor(buildStaticHeaders(), path);

    expect(block).toContain(`  Link: ${linkHeader}\n`);
    expect(block).toContain("  Vary: Accept");
  });

  it("adds the CSP for every built page to the /* block of _headers", async () => {
    const outDir = await mkdtemp(join(tmpdir(), "static-csp-"));
    await mkdir(join(outDir, "posts"));
    await writeFile(join(outDir, "index.html"), "<script>home()</script>");
    await writeFile(join(outDir, "posts", "a.html"), "<script>post()</script>");
    await writeFile(join(outDir, "_headers"), buildStaticHeaders());

    const seen: string[][] = [];
    await writeStaticContentSecurityPolicy(pathToFileURL(outDir + sep), {
      headerName: "Content-Security-Policy-Report-Only",
      policyForPages: async (pages) => {
        seen.push([...pages].sort());
        return "default-src 'self'";
      },
    });

    const blocks = (await readFile(join(outDir, "_headers"), "utf8")).split("\n\n");
    expect(seen).toEqual([["<script>home()</script>", "<script>post()</script>"]]);
    expect(blocks[0]).toMatch(
      /^\/\*\n[\s\S]*\n {2}Content-Security-Policy-Report-Only: default-src 'self'$/,
    );
    expect(blocks.find((block) => block.startsWith("/\n"))).toContain(`Link: ${linkHeader}`);

    await rm(outDir, { recursive: true });
  });

  it("fails the build when _headers has no /* block", async () => {
    const outDir = await mkdtemp(join(tmpdir(), "static-csp-"));
    await writeFile(join(outDir, "_headers"), "/\n  Vary: Accept\n");

    await expect(
      writeStaticContentSecurityPolicy(pathToFileURL(outDir + sep), {
        headerName: "Content-Security-Policy-Report-Only",
        policyForPages: async () => "default-src 'self'",
      }),
    ).rejects.toThrow("/* block");

    await rm(outDir, { recursive: true });
  });

  it("declares the security headers for every static path", () => {
    const lines = blockFor(buildStaticHeaders(), "/*")?.split("\n");

    for (const [name, value] of Object.entries(securityHeaders)) {
      expect(lines).toContain(`  ${name}: ${value}`);
    }
  });
});
