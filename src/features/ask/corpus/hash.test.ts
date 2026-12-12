import { corpusSourceHash, hashInputPaths } from "@features/ask/corpus/hash";
import { describe, expect, it } from "vite-plus/test";

const paths = await hashInputPaths();

describe("hashInputPaths", () => {
  it("includes the modules that build the generated content", () => {
    expect(paths).toContain("src/features/mcp/catalogue.ts");
    expect(paths).toContain("src/features/discovery/documents/llms.ts");
    expect(paths).toContain("src/lib/server/rate-limits.ts");
    expect(paths).toContain("src/lib/feature-flags.ts");
    expect(paths).toContain("src/content/profile.json");
  });

  it("includes content sources and the content configuration", () => {
    expect(paths).toContain("src/content.config.ts");
    expect(paths).toContain("src/content/vignettes.json");
    expect(paths.some((path) => path.startsWith("src/content/blog/"))).toBe(true);
  });

  it("includes the route wrappers the generator fetches", () => {
    expect(paths).toContain("src/features/mcp/catalogue-route.ts");
    expect(paths).toContain("src/pages/llms.txt.ts");
    expect(paths).toContain("src/pages/blog/llms.txt.ts");
    expect(paths).toContain("src/pages/developers/llms.txt.ts");
    expect(paths).toContain("src/features/cv/cv-guide.ts");
  });

  it("includes page and feature render sources", () => {
    expect(paths).toContain("src/pages/index.astro");
    expect(paths).toContain("src/pages/about.astro");
    expect(paths).toContain("src/features/home/home.tsx");
  });

  it("includes the Ask tag overrides", () => {
    expect(paths).toContain("src/features/ask/ask-tags.json");
  });

  it("excludes test files so editing one cannot move the hash", () => {
    expect(paths.filter((path) => path.endsWith(".test.ts"))).toEqual([]);
  });

  it("excludes modules the generated content does not import", () => {
    expect(paths).not.toContain("src/lib/accept.ts");
  });

  it("excludes the dependency manifest so dependency bumps cannot move the hash", () => {
    expect(paths).not.toContain("package.json");
    expect(paths).not.toContain("pnpm-lock.yaml");
    expect(paths).not.toContain("pnpm-workspace.yaml");
    expect(paths).not.toContain(".node-version");
  });

  it("includes the build config that shapes rendering", () => {
    expect(paths).toContain("astro.config.mjs");
    expect(paths).toContain("tsconfig.json");
  });

  it("excludes the generated artefacts so writing them cannot move the hash", () => {
    expect(paths).not.toContain("src/features/ask/published-pages.generated.json");
    expect(paths).not.toContain("src/features/mcp/resources.generated.json");
  });

  it("returns a sorted, de-duplicated path set", () => {
    expect(paths).toEqual([...new Set(paths)].sort());
  });
});

describe("corpusSourceHash", () => {
  it("is deterministic", async () => {
    expect(await corpusSourceHash()).toBe(await corpusSourceHash());
  });
});
