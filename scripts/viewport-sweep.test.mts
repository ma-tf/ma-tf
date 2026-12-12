import { describe, expect, it } from "vite-plus/test";

import type { Case, Measurement, Route } from "@/scripts/viewport-sweep.mts";

import {
  assess,
  buildMatrix,
  formatFailures,
  formatTable,
  parseSize,
  ROUTES,
  shotName,
  SIZES,
} from "@/scripts/viewport-sweep.mts";

const about: Route = { name: "about", path: "/about", check: "title" };
const palette: Route = { name: "palette", path: "/", check: "palette" };
const home: Route = { name: "home", path: "/", check: "page" };

function entry(route: Route, width = 390, height = 844): Case {
  return { route, size: { width, height } };
}

const flat = { scrollWidth: 390, clientWidth: 390 };

function titled(bottom: number, cue: number | null = 790): Measurement {
  return {
    ...flat,
    title: {
      text: { top: 32, bottom, left: 200, right: 330 },
      header: { top: 0, bottom: 844, left: 0, right: 390 },
      cue: cue === null ? null : { top: cue, bottom: cue + 16, left: 260, right: 366 },
    },
  };
}

describe("parseSize", () => {
  it("parses a size", () => {
    expect(parseSize("640x480")).toEqual({ width: 640, height: 480 });
  });

  it("rejects a malformed size", () => {
    expect(() => parseSize("640by480")).toThrow("must look like");
  });
});

describe("buildMatrix", () => {
  it("crosses every route with every size by default", () => {
    const matrix = buildMatrix(ROUTES, SIZES);
    expect(matrix).toHaveLength(ROUTES.length * SIZES.length);
    expect(new Set(matrix.map(shotName)).size).toBe(matrix.length);
  });

  it("covers the spec's matrix and the four vertical titles", () => {
    expect(SIZES.map((size) => `${size.width}x${size.height}`)).toEqual([
      "375x667",
      "390x844",
      "430x932",
      "667x375",
      "844x390",
      "640x480",
      "1280x800",
    ]);
    expect(ROUTES.filter((route) => route.check === "title").map((route) => route.path)).toEqual([
      "/about",
      "/contact",
      "/privacy",
      "/developers",
    ]);
  });

  it("narrows to the requested routes and sizes", () => {
    const matrix = buildMatrix(ROUTES, SIZES, { routes: ["about"], sizes: ["640x480", "1x2"] });
    expect(matrix.map(shotName)).toEqual(["about-640x480.png", "about-1x2.png"]);
  });

  it("rejects an unknown route", () => {
    expect(() => buildMatrix(ROUTES, SIZES, { routes: ["nope"], sizes: [] })).toThrow(
      'Unknown route "nope"',
    );
  });
});

describe("shotName", () => {
  it("names a screenshot by route and size", () => {
    expect(shotName(entry(palette, 667, 375))).toBe("palette-667x375.png");
  });
});

describe("assess", () => {
  it("passes a page without horizontal scroll", () => {
    expect(assess(entry(home), flat)).toEqual([]);
  });

  it("ignores sub-pixel rounding but flags horizontal scroll", () => {
    expect(assess(entry(home), { scrollWidth: 390.4, clientWidth: 390 })).toEqual([]);
    expect(assess(entry(home), { scrollWidth: 412, clientWidth: 390 })).toEqual([
      "horizontal scroll: 412px wide in 390px",
    ]);
  });

  it("passes a title above the cue", () => {
    expect(assess(entry(about), titled(700))).toEqual([]);
  });

  it("flags a title covering the cue", () => {
    expect(assess(entry(about), titled(800))).toEqual([
      "title: bottom 800px covers scroll cue at 790px",
    ]);
  });

  it("flags a title past its header and the viewport", () => {
    expect(assess(entry(about), titled(881, null))).toEqual([
      "title: bottom 881px below header bottom 844px",
      "title: bottom 881px below viewport 844px",
    ]);
  });

  it("flags a missing title", () => {
    expect(assess(entry(about), { ...flat, title: null })).toEqual([
      "title: no .title-fit inside a header",
    ]);
  });

  it("checks the palette against the viewport", () => {
    const box = { top: 160, bottom: 492, left: 16, right: 624 };
    expect(assess(entry(palette, 640, 480), { ...flat, palette: box })).toEqual([
      "palette: outside viewport (bottom 492px > 480px)",
    ]);
    expect(assess(entry(palette, 640, 800), { ...flat, palette: box })).toEqual([]);
    expect(assess(entry(palette), { ...flat, palette: null })).toEqual(["palette: did not open"]);
  });
});

describe("formatTable", () => {
  it("lays out pass and fail per route and size", () => {
    const sizes = [
      { width: 390, height: 844 },
      { width: 640, height: 480 },
    ];
    const outcomes = [
      { case: entry(home), failures: [] },
      { case: entry(home, 640, 480), failures: ["x"] },
      { case: entry(about), failures: [] },
    ];
    expect(formatTable(outcomes, sizes)).toBe(
      [
        "| route | 390x844 | 640x480 |",
        "| ----- | ------- | ------- |",
        "| home  | pass    | FAIL    |",
        "| about | pass    | -       |",
      ].join("\n"),
    );
    expect(formatFailures(outcomes)).toBe("home @ 640x480: x");
  });
});
