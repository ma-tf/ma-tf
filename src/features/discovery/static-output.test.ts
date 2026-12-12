import type { IntegrationResolvedRoute } from "astro";

import { htmlToMarkdown } from "@features/discovery/html-markdown";
import { markdownTwinSources, writeMarkdownTwins } from "@features/discovery/static-output";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vite-plus/test";

async function builtSite(pages: Record<string, string>): Promise<URL> {
  const outDir = await mkdtemp(join(tmpdir(), "markdown-twins-"));
  for (const [file, html] of Object.entries(pages)) {
    await mkdir(join(outDir, file, ".."), { recursive: true });
    await writeFile(join(outDir, file), html);
  }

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
  it("writes a markdown twin beside each built page and returns the page paths", async () => {
    const outDir = await builtSite({
      "index.html": page("Home"),
      "about.html": page("About"),
      "posts/a.html": page("A post"),
      "foo/index.html": page("Foo"),
    });

    const pages = await writeMarkdownTwins(
      outDir,
      ["posts/a.html", "index.html", "foo/index.html", "about.html"].map(
        (file) => new URL(file, outDir),
      ),
      htmlToMarkdown,
    );

    expect(pages).toEqual(["/", "/about", "/foo", "/posts/a"]);
    expect(await readFile(new URL("index.md", outDir), "utf8")).toContain('title: "Home"');
    expect(await readFile(new URL("about.md", outDir), "utf8")).toContain("About");
    expect(await readFile(new URL("posts/a.md", outDir), "utf8")).toContain("A post");
    expect(await readFile(new URL("foo.md", outDir), "utf8")).toContain("Foo");

    await rm(outDir, { recursive: true });
  });

  it("fails the build for a built page the representation map does not call a page", async () => {
    const outDir = await builtSite({ "v1.2.html": page("Dotted") });

    await expect(
      writeMarkdownTwins(outDir, [new URL("v1.2.html", outDir)], htmlToMarkdown),
    ).rejects.toThrow("/v1.2 is not a page");

    await rm(outDir, { recursive: true });
  });
});
