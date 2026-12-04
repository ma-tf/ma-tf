import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { exportedStyle, resolveStylesheet } from "@/scripts/linter-rules/tailwind-worker.mjs";

const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function temporaryProject(files: Record<string, string>): string {
  const directory = mkdtempSync(join(tmpdir(), "tailwind-worker-"));
  directories.push(directory);
  for (const [relative, contents] of Object.entries(files)) {
    const full = join(directory, relative);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, contents);
  }
  return directory;
}

function manifest(fields: Record<string, unknown>): string {
  return JSON.stringify({ name: "pkg", ...fields });
}

describe("exportedStyle", () => {
  it("ignores exports that are not a map", () => {
    expect(exportedStyle("./index.css", "theme.css")).toBeNull();
    expect(exportedStyle(undefined, "theme.css")).toBeNull();
  });

  it("prefers an exact subpath and its style condition", () => {
    const exports = {
      "./theme.css": { style: "./dist/theme.css", default: "./theme.js" },
      "./*": "./src/*",
    };
    expect(exportedStyle(exports, "theme.css")).toBe("./dist/theme.css");
  });

  it("matches the longest wildcard pattern", () => {
    const exports = {
      "./*": "./any/*",
      "./themes/*.css": { default: "./dist/themes/*.css" },
      "./ignored": "./ignored.css",
    };
    expect(exportedStyle(exports, "themes/dark.css")).toBe("./dist/themes/dark.css");
    expect(exportedStyle(exports, "other.css")).toBe("./any/other.css");
  });

  it("skips wildcards that cannot match or have no style target", () => {
    const exports = { "./themes/*.css": { types: "./x.d.ts" }, "./long-prefix-*": "./x/*" };
    expect(exportedStyle(exports, "themes/dark.css")).toBeNull();
    expect(exportedStyle(exports, "short")).toBeNull();
  });
});

describe("resolveStylesheet", () => {
  it("resolves relative and absolute imports with css and index fallbacks", () => {
    const root = temporaryProject({
      "styles/a.css": "a",
      "styles/b/index.css": "b",
    });
    expect(resolveStylesheet(root, "./styles/a.css")).toBe(join(root, "styles/a.css"));
    expect(resolveStylesheet(root, "./styles/a")).toBe(join(root, "styles/a.css"));
    expect(resolveStylesheet(root, join(root, "styles/b"))).toBe(join(root, "styles/b/index.css"));
    expect(resolveStylesheet(root, "./styles/missing")).toBeNull();
  });

  it("maps tailwindcss to its index stylesheet", () => {
    const root = temporaryProject({
      "node_modules/tailwindcss/package.json": manifest({}),
      "node_modules/tailwindcss/index.css": "tw",
    });
    expect(resolveStylesheet(root, "tailwindcss")).toBe(
      join(root, "node_modules/tailwindcss/index.css"),
    );
  });

  it("walks up to the nearest node_modules for scoped packages and subpaths", () => {
    const root = temporaryProject({
      "node_modules/@scope/kit/package.json": manifest({
        exports: { "./theme.css": { style: "./dist/theme.css" } },
      }),
      "node_modules/@scope/kit/dist/theme.css": "theme",
      "node_modules/@scope/kit/raw/base.css": "base",
      "src/deep/file.css": "",
    });
    const from = join(root, "src/deep");
    expect(resolveStylesheet(from, "@scope/kit/theme.css")).toBe(
      join(root, "node_modules/@scope/kit/dist/theme.css"),
    );
    expect(resolveStylesheet(from, "@scope/kit/raw/base")).toBe(
      join(root, "node_modules/@scope/kit/raw/base.css"),
    );
  });

  it("returns null for missing packages and malformed ids", () => {
    const root = temporaryProject({ "src/file.css": "" });
    expect(resolveStylesheet(join(root, "src"), "not-installed")).toBeNull();
    expect(resolveStylesheet(root, "")).toBeNull();
  });

  it("resolves a package root through exports, style, main, then index", () => {
    const root = temporaryProject({
      "node_modules/exported/package.json": manifest({ exports: { ".": { style: "./e.css" } } }),
      "node_modules/exported/e.css": "",
      "node_modules/string/package.json": manifest({ exports: "./s.css" }),
      "node_modules/string/s.css": "",
      "node_modules/styled/package.json": manifest({ style: "./style.css", main: "./main.js" }),
      "node_modules/styled/style.css": "",
      "node_modules/mained/package.json": manifest({ style: "./gone.css", main: "./main.css" }),
      "node_modules/mained/main.css": "",
      "node_modules/plain/package.json": "not json",
      "node_modules/plain/index.css": "",
    });
    const modules = join(root, "node_modules");
    expect(resolveStylesheet(root, "exported")).toBe(join(modules, "exported/e.css"));
    expect(resolveStylesheet(root, "string")).toBe(join(modules, "string/s.css"));
    expect(resolveStylesheet(root, "styled")).toBe(join(modules, "styled/style.css"));
    expect(resolveStylesheet(root, "mained")).toBe(join(modules, "mained/main.css"));
    expect(resolveStylesheet(root, "plain")).toBe(join(modules, "plain/index.css"));
  });
});
