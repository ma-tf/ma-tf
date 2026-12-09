import type { Vec3 } from "@features/home/runtime/sphere-geometry";

import { frameAt, sidewaysSpacing, type FlightRoute } from "@features/home/runtime/flight-path";
import { planFlight } from "@features/home/runtime/flight-plan";
import { describe, expect, it } from "vite-plus/test";

const viewport = { width: 1920, height: 1080 };
const VIEWPORTS = [viewport, { width: 390, height: 664 }];
const ROW = ["/about", "/contact", "/privacy", "/developers"];
const SECTIONS = ["/blog", "/projects", "/photography", "/vignettes", "/graphics", "/music"];
const PAGES = ["/", "/cv", ...ROW, ...SECTIONS, "/blog/design", "/posts/hello", "/vignettes/first"];
const REVERSED: Record<FlightRoute["direction"], FlightRoute["direction"]> = {
  forward: "back",
  back: "forward",
  left: "right",
  right: "left",
  pan: "pan",
};
const ORIGIN: Vec3 = [0, 0, 0];

const planned = new Map<string, FlightRoute | undefined>();
const flies = (from: string, to: string, size = viewport) => {
  const key = `${size.width}x${size.height} ${from}>${to}`;
  if (!planned.has(key)) planned.set(key, planFlight(from, to, size));
  return planned.get(key);
};
const plan = (from: string, to: string, size = viewport) => {
  const route = flies(from, to, size);
  if (!route) throw new Error(`${from} to ${to} does not fly`);
  return route;
};
const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const plus = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const at = (path: string, size = viewport) =>
  path === "/" ? ORIGIN : plan("/", path, size).offset;
const expectNear = (actual: Vec3 | undefined, expected: Vec3 | undefined) => {
  for (const axis of [0, 1, 2] as const) {
    expect(actual?.[axis]).toBeCloseTo(expected?.[axis] ?? Number.NaN, 9);
  }
};
const expectPasses = (from: string, to: string, places: string[]) => {
  const passed = plan(from, to).passing.map((centre) => plus(at(from), centre));
  expect(passed).toHaveLength(places.length);
  for (const [i, place] of places.entries()) expectNear(passed[i], at(place));
};
const pairs = PAGES.flatMap((from) =>
  PAGES.filter((to) => flies(from, to)).map((to) => [from, to]),
);

describe("planFlight", () => {
  it("flies Back as the reverse of the flight out, passing the same spheres the other way", () => {
    for (const [a = "/", b = "/"] of pairs.filter(([a = "/", b = "/"]) => a < b)) {
      const out = plan(a, b);
      const back = plan(b, a);
      expect(back.direction).toBe(REVERSED[out.direction]);
      expectNear(back.offset, minus(ORIGIN, out.offset));
      const mirrored = [...out.passing].reverse().map((centre) => minus(centre, out.offset));
      expect(back.passing).toHaveLength(mirrored.length);
      for (const [i, centre] of mirrored.entries()) expectNear(back.passing[i], centre);
    }
  });

  it("lands where the page sits, whichever page it leaves", () => {
    for (const size of VIEWPORTS) {
      for (const [a = "/", b = "/"] of pairs) {
        expectNear(plan(a, b, size).offset, minus(at(b, size), at(a, size)));
      }
    }
  });

  it("flies forward from the homepage into a section and through Blog to a post", () => {
    for (const section of SECTIONS) {
      expect(plan("/", section)).toMatchObject({ direction: "forward", passing: [] });
      expect(plan("/", section).offset[2]).toBe(14);
      expect(Math.hypot(...at(section).slice(0, 2))).toBeCloseTo(3.4, 10);
    }
    expect(plan("/", "/posts/hello").direction).toBe("forward");
    expect(plan("/", "/posts/hello").offset[2]).toBe(28);
    expectPasses("/", "/posts/hello", ["/blog"]);
    expectNear(at("/blog/design"), at("/blog"));
    for (const parent of ["/blog", "/blog/design"]) {
      expect(plan(parent, "/posts/hello")).toMatchObject({
        direction: "forward",
        offset: [0, 0, 14],
        passing: [],
      });
    }
  });

  it("puts Blog at the top of the ring and the sections one ring step apart", () => {
    expectNear(at("/blog"), [0, 3.4, 14]);
    for (const [i, section] of SECTIONS.entries()) {
      const next = SECTIONS[(i + 1) % SECTIONS.length] ?? "/blog";
      expect(plan(section, next).direction).toBe("pan");
      expect(Math.hypot(...plan(section, next).offset)).toBeCloseTo(3.4, 10);
    }
    expectPasses("/posts/hello", "/music", ["/blog"]);
    expectPasses("/blog", "/projects", []);
  });

  it("flies sideways along the row a step apart, right of the homepage and CV to its left", () => {
    for (const size of VIEWPORTS) {
      for (const [i, page] of ROW.entries()) {
        expect(at(page, size)).toEqual([(i + 1) * sidewaysSpacing(size), 0, 0]);
        expect(plan("/", page, size).direction).toBe("right");
      }
      expect(at("/cv", size)).toEqual([-sidewaysSpacing(size), 0, 0]);
    }
    expect(plan("/", "/cv").direction).toBe("left");
    expect(plan("/about", "/music").direction).toBe("left");
    expect(plan("/blog", "/developers").offset[2]).toBe(-14);
  });

  it("runs the row through the homepage's sphere", () => {
    expectPasses("/blog", "/about", ["/"]);
    expectPasses("/about", "/cv", ["/"]);
    expectPasses("/about", "/music", ["/"]);
    expectPasses("/", "/about", []);
    expectPasses("/about", "/contact", []);
    expectPasses("/blog", "/developers", ["/", "/about", "/contact", "/privacy"]);
    expectPasses("/posts/hello", "/developers", ["/blog", "/", "/about", "/contact", "/privacy"]);
    expectPasses("/developers", "/", ["/privacy", "/contact", "/about"]);
  });

  it("passes in front of the spheres it flies by", () => {
    for (const [from = "/", to = "/"] of pairs) {
      const route = plan(from, to);
      if (!("passes" in route)) continue;
      for (const [i, centre] of route.passing.entries()) {
        const camera = frameAt(route, route.passes[i] ?? 0).leaving.camera;
        expect(Math.hypot(camera[0] - centre[0], camera[1] - centre[1])).toBeLessThan(0.05);
        expect(camera[2]).toBeLessThan(centre[2]);
      }
    }
  });

  it("adds every flight of a journey up to the offset between its two ends", () => {
    let seed = 7;
    const next = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let run = 0; run < 60; run++) {
      const journey = Array.from(
        { length: 2 + Math.floor(next() * 8) },
        () => PAGES[Math.floor(next() * PAGES.length)] ?? "/",
      );
      const travelled = journey
        .slice(1)
        .map((to, i): Vec3 => {
          const route = flies(journey[i] ?? to, to);
          return route ? frameAt(route, 1).leaving.camera : ORIGIN;
        })
        .reduce(plus, ORIGIN);
      expectNear(travelled, minus(at(journey.at(-1) ?? "/"), at(journey[0] ?? "/")));
    }
  });

  it("does not fly within one place or to or from a page with no place", () => {
    for (const [from, to] of [
      ["/", "/"],
      ["/blog", "/blog/design"],
      ["/blog/design", "/blog/code"],
      ["/vignettes/first", "/vignettes/second"],
      ["/posts/hello", "/posts/world"],
      ["/postscript", "/"],
      ["/about", "/posts"],
      ["/about/nothing", "/blog"],
    ] as const) {
      expect(planFlight(from, to, viewport)).toBeUndefined();
      expect(planFlight(to, from, viewport)).toBeUndefined();
    }
  });

  it("seeds each flight's jostle from its two pages alone", () => {
    expect(plan("/blog", "/about").seed).not.toBe(plan("/about", "/blog").seed);
    expect(plan("/", "/blog").seed).not.toBe(plan("/", "/music").seed);
  });
});
