import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { afterEach, describe, expect, it } from "vite-plus/test";

import { findStatic, readBody, staticCandidates, toHeaders } from "@/scripts/preview-server.mts";

const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function buildDirectory(files: string[]): string {
  const directory = mkdtempSync(join(tmpdir(), "preview-server-"));
  directories.push(directory);
  for (const file of files) {
    const path = join(directory, file);
    mkdirSync(join(path, ".."), { recursive: true });
    writeFileSync(path, file);
  }
  return directory;
}

function request(method: string | undefined, chunks: Buffer[]) {
  return Object.assign(Readable.from(chunks), { method });
}

describe("preview static candidates", () => {
  it("maps the root to the homepage", () => {
    expect(staticCandidates("/")).toEqual(["index.html"]);
  });

  it("tries the exact file before the page with the same name", () => {
    expect(staticCandidates("/music")).toEqual(["music", "music.html"]);
    expect(staticCandidates("/vignettes/chuo-line")).toEqual([
      "vignettes/chuo-line",
      "vignettes/chuo-line.html",
    ]);
  });

  it("refuses to climb out of the build directory", () => {
    expect(staticCandidates("..%2fpackage.json")).toEqual([]);
    expect(staticCandidates("../package.json")).toEqual([]);
  });
});

describe("preview static lookup", () => {
  it("finds the exact file first", async () => {
    const directory = buildDirectory(["music", "music.html"]);

    await expect(findStatic("/music", directory)).resolves.toBe(join(directory, "music"));
  });

  it("falls back to the page with the same name", async () => {
    const directory = buildDirectory(["vignettes/chuo-line.html"]);

    await expect(findStatic("/vignettes/chuo-line", directory)).resolves.toBe(
      join(directory, "vignettes/chuo-line.html"),
    );
  });

  it("returns null when nothing matches", async () => {
    const directory = buildDirectory(["index.html"]);

    await expect(findStatic("/missing", directory)).resolves.toBeNull();
    await expect(findStatic("../package.json", directory)).resolves.toBeNull();
  });
});

describe("preview request body", () => {
  it("skips the body for GET, HEAD and unknown methods", async () => {
    for (const method of ["GET", "HEAD", undefined]) {
      await expect(readBody(request(method, [Buffer.from("ignored")]))).resolves.toBeUndefined();
    }
  });

  it("joins the chunks of a POST body", async () => {
    const body = await readBody(request("POST", [Buffer.from("ab"), Buffer.from("cd")]));

    expect(body?.toString()).toBe("abcd");
  });

  it("returns undefined for an empty POST body", async () => {
    await expect(readBody(request("POST", []))).resolves.toBeUndefined();
  });
});

describe("preview request headers", () => {
  it("copies single values, repeats list values and drops missing ones", () => {
    const headers = toHeaders({
      accept: "text/markdown",
      "x-list": ["one", "two"],
      "x-missing": undefined,
    });

    expect(headers.get("accept")).toBe("text/markdown");
    expect(headers.get("x-list")).toBe("one, two");
    expect(headers.has("x-missing")).toBe(false);
  });
});
