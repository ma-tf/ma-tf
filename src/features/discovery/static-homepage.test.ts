import { linkHeader } from "@features/discovery/catalog";
import { htmlToMarkdown } from "@features/discovery/html-markdown";
import { buildStaticHeaders } from "@features/discovery/static-headers";
import {
  writeHomeMarkdown,
  writeStaticContentSecurityPolicy,
} from "@features/discovery/static-homepage";
import { securityHeaders } from "@lib/server/request-pipeline";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vite-plus/test";

import homeMarkdown, { config } from "@/netlify/edge-functions/home-markdown";

function edge(accept: string) {
  return homeMarkdown(new Request("https://m4t.tf/", { headers: { Accept: accept } }));
}

describe("homepage markdown", () => {
  it("writes a markdown copy of the built homepage", async () => {
    const outDir = await mkdtemp(join(tmpdir(), "home-markdown-"));
    await writeFile(
      join(outDir, "index.html"),
      "<html><head><title>Home</title></head><body><h1>Hello</h1></body></html>",
    );

    await writeHomeMarkdown(pathToFileURL(outDir + sep), htmlToMarkdown);

    const markdown = await readFile(join(outDir, "index.md"), "utf8");
    expect(markdown).toContain('title: "Home"');
    expect(markdown).toContain("Hello");

    await rm(outDir, { recursive: true });
  });

  it("rewrites a client that prefers markdown to the markdown copy", () => {
    expect(edge("text/markdown")?.href).toBe("https://m4t.tf/index.md");
  });

  it("passes through a client that rates HTML higher", () => {
    expect(edge("text/html, text/markdown;q=0.5")).toBeUndefined();
  });

  it("runs only for requests that name markdown", () => {
    expect(config.path).toBe("/");
    expect(new RegExp(config.header.accept).test("text/html,*/*;q=0.8")).toBe(false);
  });

  it.each(["/", "/index.md"])("declares the discovery headers for %s", (path) => {
    const block = buildStaticHeaders()
      .split("\n\n")
      .find((candidate) => candidate.startsWith(`${path}\n`));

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
    const block = buildStaticHeaders()
      .split("\n\n")
      .find((candidate) => candidate.startsWith("/*\n"));

    const lines = block?.split("\n");
    for (const [name, value] of Object.entries(securityHeaders)) {
      expect(lines).toContain(`  ${name}: ${value}`);
    }
  });
});
