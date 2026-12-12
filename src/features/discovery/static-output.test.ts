import type { IntegrationResolvedRoute } from "astro";

import { linkHeader, representationsOf } from "@features/discovery/catalog";
import { htmlToMarkdown } from "@features/discovery/html-markdown";
import { buildStaticHeaders } from "@features/discovery/static-headers";
import {
  markdownTwinSources,
  writeMarkdownTwins,
  writeStaticContentSecurityPolicy,
} from "@features/discovery/static-output";
import { securityHeaders } from "@lib/server/request-pipeline";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vite-plus/test";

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

  it("names an index page's twin as the representation map does", async () => {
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
    expect(representationsOf("/foo")).toMatchObject({ twin: "/foo.md" });

    await rm(outDir, { recursive: true });
  });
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
