import { describe, expect, it } from "vite-plus/test";

import {
  batchUploads,
  findRejectedPaths,
  formatPlan,
  msUntilUpdateAllowed,
  planDeploy,
  UPDATE_INTERVAL_MS,
} from "@/scripts/deploy-neocities.mts";

const file = (path: string, sha1 = "a", size = 10) => ({ path, sha1, size });
const remoteFile = (path: string, sha1_hash = "a", updated_at = "") => ({
  path,
  is_directory: false,
  size: 10,
  sha1_hash,
  updated_at,
});
const remoteDir = (path: string) => ({ path, is_directory: true });

describe("planDeploy", () => {
  it("uploads everything against an empty site", () => {
    const plan = planDeploy([file("index.html"), file("blog/a.html")], []);

    expect(plan.uploads.map((upload) => upload.path)).toEqual(["index.html", "blog/a.html"]);
    expect(plan.deletes).toEqual([]);
    expect(plan.unchanged).toBe(0);
  });

  it("uploads only new or changed files", () => {
    const plan = planDeploy(
      [file("index.html", "same"), file("about.html", "new"), file("cv.html")],
      [remoteFile("index.html", "same"), remoteFile("about.html", "old")],
    );

    expect(plan.uploads.map((upload) => upload.path)).toEqual(["about.html", "cv.html"]);
    expect(plan.unchanged).toBe(1);
  });

  it("deletes stale files and keeps directories that still hold local files", () => {
    const plan = planDeploy(
      [file("index.html"), file("blog/a.html")],
      [
        remoteFile("index.html"),
        remoteDir("blog"),
        remoteFile("blog/a.html"),
        remoteFile("blog/old.html"),
        remoteFile("style.css"),
      ],
    );

    expect(plan.deletes).toEqual(["blog/old.html", "style.css"]);
  });

  it("deletes only the topmost stale directory, not its contents", () => {
    const plan = planDeploy(
      [file("index.html")],
      [
        remoteFile("index.html"),
        remoteDir("old"),
        remoteDir("old/deep"),
        remoteFile("old/a.html"),
        remoteFile("old/deep/b.html"),
      ],
    );

    expect(plan.deletes).toEqual(["old"]);
  });
});

describe("findRejectedPaths", () => {
  it("rejects Netlify config files and types off the free list", () => {
    expect(
      findRejectedPaths([
        "_headers",
        "_redirects",
        "index.html",
        "a/b.MD",
        "x.exe",
        "LICENSE",
        "font.woff2",
      ]),
    ).toEqual(["_headers", "_redirects", "x.exe", "LICENSE"]);
  });

  it("rejects a path containing two dots in a row, which Neocities calls invalid", () => {
    expect(findRejectedPaths(["_astro/_...slug_.astro.js", "_astro/a.b.js"])).toEqual([
      "_astro/_...slug_.astro.js",
    ]);
  });
});

describe("batchUploads", () => {
  it("splits by file count and by bytes, keeping order", () => {
    const files = [file("a", "a", 4), file("b", "b", 4), file("c", "c", 4), file("d", "d", 1)];

    expect(
      batchUploads(files, { maxFiles: 2, maxBytes: 100 }).map((batch) => batch.length),
    ).toEqual([2, 2]);
    expect(batchUploads(files, { maxFiles: 10, maxBytes: 8 }).map((batch) => batch.length)).toEqual(
      [2, 2],
    );
  });

  it("puts an oversized file in a batch of its own", () => {
    expect(batchUploads([file("big", "x", 50)], { maxFiles: 10, maxBytes: 8 })).toHaveLength(1);
  });

  it("returns no batches for no uploads", () => {
    expect(batchUploads([])).toEqual([]);
  });
});

describe("msUntilUpdateAllowed", () => {
  const updated = "Tue, 01 Sep 2026 12:00:00 +0000";
  const at = Date.parse(updated);

  it("waits out the rest of the interval after the latest update", () => {
    expect(msUntilUpdateAllowed([remoteFile("a", "a", updated)], at + 60_000)).toBe(
      UPDATE_INTERVAL_MS - 60_000,
    );
  });

  it("allows an update once the interval has passed or with no dates", () => {
    expect(msUntilUpdateAllowed([remoteFile("a", "a", updated)], at + UPDATE_INTERVAL_MS)).toBe(0);
    expect(msUntilUpdateAllowed([remoteDir("a")], at)).toBe(0);
  });
});

describe("formatPlan", () => {
  it("summarises counts and bytes", () => {
    const plan = { uploads: [file("index.html", "a", 2048)], deletes: ["old.html"], unchanged: 3 };

    expect(formatPlan(plan, [plan.uploads])).toBe(
      [
        "upload 1 file(s), 2.0 KiB, in 1 request(s)",
        "  + index.html (2.0 KiB)",
        "delete 1 path(s)",
        "  - old.html",
        "unchanged 3 file(s)",
      ].join("\n"),
    );
  });
});
