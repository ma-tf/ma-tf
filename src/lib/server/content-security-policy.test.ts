import { policyForPages } from "@lib/server/content-security-policy";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vite-plus/test";

function hashOf(body: string): string {
  return `'sha256-${createHash("sha256").update(body).digest("base64")}'`;
}

async function directive(pages: string[], name: string): Promise<string | undefined> {
  return (await policyForPages(pages)).split("; ").find((entry) => entry.startsWith(`${name} `));
}

describe("policyForPages", () => {
  it("hashes the exact text of each inline script", async () => {
    const body = '\n\tconst stored = localStorage.getItem("theme");\n';

    expect(await directive([`<script>${body}</script>`], "script-src")).toContain(hashOf(body));
  });

  it("hashes module scripts but skips scripts loaded by src", async () => {
    const html = [
      '<script type="module">import "./a.js";</script>',
      '<script type="module" src="/_astro/page.js"></script>',
      '<script data-src="x" src=/b.js></script>',
    ].join("");

    const scriptSrc = await directive([html], "script-src");

    expect(scriptSrc).toContain(hashOf('import "./a.js";'));
    expect(scriptSrc).not.toContain(hashOf(""));
  });

  it("skips JSON-LD and other data blocks", async () => {
    const html = [
      '<script type="application/ld+json">{"@type":"Person"}</script>',
      "<script type='application/json'>{}</script>",
      '<script type="text/template"><p>hi</p></script>',
    ].join("");

    expect(await directive([html], "script-src")).not.toContain("sha256-");
  });

  it("unions, deduplicates and sorts the scripts of every page", async () => {
    const pages = ["<script>b()</script><script>a()</script>", "<SCRIPT>b()</SCRIPT>"];
    const hashes = (await directive(pages, "script-src"))?.match(/'sha256-[^']+'/g);

    expect(hashes).toEqual([hashOf("a()"), hashOf("b()")].sort());
  });

  it("allows only WebAssembly compilation in script-src and unsafe-inline in style-src alone", async () => {
    const policy = await policyForPages(["<script>a()</script>"]);
    const scriptSrc = (await directive([], "script-src"))?.split(" ");

    expect(scriptSrc).toContain("'wasm-unsafe-eval'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("https://www.gstatic.com");
    expect(policy.match(/'unsafe-inline'/g)).toHaveLength(1);
    expect(await directive([], "style-src")).toContain("'unsafe-inline'");
  });

  it("forbids framing, plugins and base rewrites", async () => {
    expect(await directive([], "frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(await directive([], "object-src")).toBe("object-src 'none'");
    expect(await directive([], "base-uri")).toBe("base-uri 'self'");
  });

  it("lets every page reach the cursor relay, since prerendered pages share one policy", async () => {
    expect((await directive([], "connect-src"))?.split(" ")).toContain("wss://cursors.m4t.tf");
  });
});
