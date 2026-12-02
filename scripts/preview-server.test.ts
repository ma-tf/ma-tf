import { describe, expect, it } from "vite-plus/test";

import { staticCandidates } from "@/scripts/preview-server.mts";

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
