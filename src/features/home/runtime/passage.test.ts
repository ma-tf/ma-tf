import type { Place } from "@lib/page-inventory";

import { passage } from "@features/home/runtime/passage";
import { describe, expect, it } from "vite-plus/test";

const SECTION_PATHS = ["/blog", "/projects", "/photography", "/vignettes", "/graphics", "/music"];
const section = (path: string, depth: 0 | 1 = 0): Place => ({
  kind: "section",
  turn: SECTION_PATHS.indexOf(path) / SECTION_PATHS.length,
  depth,
});
const row = (slot: number): Place => ({ kind: "row", slot });
const HOMEPAGE: Place = { kind: "homepage" };

describe("passage", () => {
  const waypoints = (from: string, to: string) => passage(from, to)?.waypoints;

  it("descends from the homepage to a section and through Blog to a post", () => {
    expect(passage("/", "/music")).toEqual({
      kind: "depth",
      from: HOMEPAGE,
      to: section("/music"),
      waypoints: [],
    });
    expect(passage("/", "/posts/hello")).toMatchObject({
      kind: "depth",
      waypoints: [section("/blog")],
    });
    expect(passage("/posts/hello", "/")).toMatchObject({
      kind: "depth",
      waypoints: [section("/blog")],
    });
    expect(passage("/blog/design", "/posts/hello")).toMatchObject({ kind: "depth", waypoints: [] });
  });

  it("pans across the ring between sections, out of and into a post through Blog", () => {
    expect(passage("/blog", "/projects")).toMatchObject({ kind: "pan", waypoints: [] });
    expect(waypoints("/posts/hello", "/music")).toEqual([section("/blog")]);
    expect(waypoints("/music", "/posts/hello")).toEqual([section("/blog")]);
  });

  it("flies sideways along the row through the homepage", () => {
    expect(passage("/", "/about")).toMatchObject({ kind: "sideways", waypoints: [] });
    expect(waypoints("/about", "/cv")).toEqual([HOMEPAGE]);
    expect(waypoints("/blog", "/developers")).toEqual([HOMEPAGE, row(1), row(2), row(3)]);
    expect(waypoints("/posts/hello", "/developers")).toEqual([
      section("/blog"),
      HOMEPAGE,
      row(1),
      row(2),
      row(3),
    ]);
    expect(waypoints("/developers", "/")).toEqual([row(3), row(2), row(1)]);
    expect(passage("/about", "/music")).toMatchObject({ kind: "sideways", waypoints: [HOMEPAGE] });
  });

  it("does not fly within one place or to or from a page with no place", () => {
    for (const [from, to] of [
      ["/", "/"],
      ["/blog", "/blog/design"],
      ["/vignettes/first", "/vignettes/second"],
      ["/posts/hello", "/posts/world"],
      ["/postscript", "/"],
      ["/about", "/posts"],
    ] as const) {
      expect(passage(from, to)).toBeUndefined();
    }
  });
});
