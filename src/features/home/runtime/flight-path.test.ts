import {
  DEPTH_FOG,
  MAX_CARD_SCALE,
  cardKeyframes,
  focalPixels,
  flightMs,
  frameAt,
  panRoute,
  sectionCentre,
  sidewaysRoute,
  type FlightRole,
  type FlightRoute,
} from "@features/home/runtime/flight-path";
import {
  FOCAL as SPHERE_FOCAL,
  REST_CAMERA,
  SPHERE_RADIUS,
  type Vec3,
} from "@features/home/runtime/sphere-geometry";
import { describe, expect, it } from "vite-plus/test";

const SECTIONS = 6;
const FOCAL = focalPixels(1280, 800);
const ROLES: FlightRole[] = ["leaving", "arriving"];
const TIMES = Array.from({ length: 401 }, (_, i) => i / 400);

const centres = [
  ...Array.from({ length: SECTIONS }, (_, i) => sectionCentre(i / SECTIONS)),
  sectionCentre(),
];
const routes: FlightRoute[] = centres.flatMap((section) => [
  { direction: "forward", section },
  { direction: "back", section },
]);

const eyeFrom = ([x, y, z]: Vec3) =>
  Math.hypot(x + REST_CAMERA[0], y + REST_CAMERA[1], z + REST_CAMERA[2]);

const scaleOf = (keyframe: Keyframe) =>
  Number(/scale\(([^)]+)\)/.exec(String(keyframe.transform))?.[1]);

describe("sectionCentre", () => {
  it("puts Blog at the top of the circle and the rest clockwise, all at one depth", () => {
    const [blog, projects, , , , music] = centres;
    expect(blog?.[0]).toBeCloseTo(0);
    expect(blog?.[1]).toBeGreaterThan(3);
    expect(projects?.[0]).toBeGreaterThan(0);
    expect(music?.[0]).toBeLessThan(0);
    expect(new Set(centres.map(([, , z]) => z)).size).toBe(1);
  });

  it("places a page outside the sections straight ahead at the same depth", () => {
    const [x, y, z] = sectionCentre();
    expect([x, y]).toEqual([0, 0]);
    expect(z).toBe(centres[0]?.[2]);
  });
});

describe("frameAt", () => {
  it("starts inside the sphere being left and ends inside the destination at rest", () => {
    for (const route of routes) {
      expect(frameAt(route, 0).leaving.camera.map(Math.abs)).toEqual([0, 0, 0]);
      expect(frameAt(route, 1).arriving.camera.map(Math.abs)).toEqual([0, 0, 0]);
      expect(frameAt(route, 0).leaving.opacity).toBe(1);
      expect(frameAt(route, 1).arriving.opacity).toBe(1);
      expect(frameAt(route, 1).leaving.opacity).toBe(0);
    }
  });

  it("keeps the destination sphere hidden while the eye is inside the sphere it left", () => {
    for (const route of routes) {
      for (const t of TIMES) {
        const frame = frameAt(route, t);
        if (eyeFrom(frame.leaving.camera) <= SPHERE_RADIUS) {
          expect(frame.arriving.opacity).toBe(0);
        }
      }
    }
  });

  it("fades the section out gradually going back, gone once the eye re-enters the homepage", () => {
    for (const route of routes.filter(({ direction }) => direction === "back")) {
      const opacities = TIMES.map((t) => frameAt(route, t).leaving.opacity);
      for (const [i, opacity] of opacities.entries()) {
        expect(opacity).toBeLessThanOrEqual(opacities[i - 1] ?? 1);
        const frame = frameAt(route, TIMES[i] ?? 0);
        if (eyeFrom(frame.arriving.camera) <= SPHERE_RADIUS) expect(opacity).toBe(0);
      }
      expect(frameAt(route, 0.3).leaving.opacity).toBeLessThan(0.95);
      expect(frameAt(route, 0.5).leaving.opacity).toBeLessThan(0.6);
    }
  });
});

describe("cardKeyframes", () => {
  it("gives each page's content the same opacity as its sphere at every sample", () => {
    for (const route of routes) {
      for (const role of ROLES) {
        const keyframes = cardKeyframes(route, role, FOCAL);
        const samples = keyframes.length - 1;
        for (const [i, keyframe] of keyframes.entries()) {
          expect(keyframe.opacity).toBe(frameAt(route, i / samples)[role].opacity);
        }
      }
    }
  });

  it("never shows content held at the scale cap", () => {
    for (const route of routes) {
      for (const role of ROLES) {
        for (const keyframe of cardKeyframes(route, role, FOCAL)) {
          const scale = scaleOf(keyframe);
          expect(scale).toBeLessThanOrEqual(MAX_CARD_SCALE + 1e-9);
          if (scale >= MAX_CARD_SCALE - 1e-9) expect(keyframe.opacity).toBe(0);
        }
      }
    }
  });

  it("moves the page being left visibly within the first two frames", () => {
    for (const route of routes) {
      const scale = scaleOf(cardKeyframes(route, "leaving", FOCAL)[3] ?? {});
      expect(Math.abs(Math.log(scale))).toBeGreaterThan(0.1);
    }
  });

  it("rests at full size in the centre at the ends it is seen", () => {
    const route: FlightRoute = { direction: "forward", section: centres[1] ?? sectionCentre() };
    const [first] = cardKeyframes(route, "leaving", FOCAL);
    const last = cardKeyframes(route, "arriving", FOCAL).at(-1);
    expect(first?.transform).toBe("translate(0px, 0px) scale(1)");
    expect(last?.transform).toBe("translate(0px, 0px) scale(1)");
  });

  it("scales the travel by the viewport's larger side, as the sphere is drawn", () => {
    expect(focalPixels(1280, 800)).toBe(focalPixels(800, 1280));
    expect(focalPixels(2000, 1000)).toBe(2 * focalPixels(1000, 500));
  });
});

describe("sidewaysRoute", () => {
  const VIEWPORTS = [
    [1920, 1080],
    [390, 844],
    [3440, 1440],
    [1024, 1024],
  ] as const;
  const PULLED = 400 / 1400;
  const PUSHING = 1000 / 1400;
  const eye = ([x, , z]: Vec3) => [x, z + REST_CAMERA[2]] as const;

  it("shows the whole sphere centred at the end of the pull-back, within the shorter side", () => {
    for (const [width, height] of VIEWPORTS) {
      const route = sidewaysRoute("right", width, height);
      const [x, z] = eye(frameAt(route, PULLED).leaving.camera);
      const radius =
        (SPHERE_FOCAL * SPHERE_RADIUS) / Math.sqrt(z * z - SPHERE_RADIUS * SPHERE_RADIUS);
      const visible = (500 * Math.min(width, height)) / Math.max(width, height);
      expect(radius / visible).toBeCloseTo(0.85);
      expect(Math.abs(x / route.destination[0])).toBeLessThan(0.05);
    }
  });

  it("shrinks the card visibly within the first few frames", () => {
    for (const [width, height] of VIEWPORTS) {
      const route = sidewaysRoute("right", width, height);
      const keyframes = cardKeyframes(route, "leaving", focalPixels(width, height));
      expect(scaleOf(keyframes[5] ?? {})).toBeLessThan(0.9);
    }
  });

  it("keeps the destination off-screen until the pan and the origin off-screen at the end", () => {
    for (const [width, height] of VIEWPORTS) {
      const half = (500 * width) / Math.max(width, height) / SPHERE_FOCAL;
      const overhang = (camera: Vec3) => {
        const [x, z] = eye(camera);
        return Math.abs(x) - Math.abs(z) * half - SPHERE_RADIUS * Math.hypot(1, half);
      };
      for (const direction of ["right", "left"] as const) {
        const route = sidewaysRoute(direction, width, height);
        expect(overhang(frameAt(route, 200 / 1400).arriving.camera)).toBeGreaterThan(0);
        expect(overhang(frameAt(route, 1200 / 1400).leaving.camera)).toBeGreaterThan(0);
      }
    }
  });

  it("starts and lands at rest, fully visible throughout, and mirrors left and right", () => {
    const right = sidewaysRoute("right", 1920, 1080);
    const left = sidewaysRoute("left", 1920, 1080);
    expect(left.destination[0]).toBe(-right.destination[0]);
    expect(frameAt(right, 0).leaving.camera.map(Math.abs)).toEqual([0, 0, 0]);
    expect(frameAt(right, 1).arriving.camera.map(Math.abs)).toEqual([0, 0, 0]);
    for (const t of TIMES) {
      const frame = frameAt(right, t);
      expect([frame.leaving.opacity, frame.arriving.opacity]).toEqual([1, 1]);
      expect(frame.leaving.camera[2]).toBeLessThanOrEqual(0);
    }
    expect(cardKeyframes(right, "arriving", FOCAL).at(-1)?.transform).toBe(
      "translate(0px, 0px) scale(1)",
    );
  });

  it("lifts the fog for the pan and restores it on landing", () => {
    for (const direction of ["right", "left"] as const) {
      const route = sidewaysRoute(direction, 1920, 1080);
      const fogAt = (t: number) => frameAt(route, t).fog;

      expect(DEPTH_FOG).toBe(0.3);
      expect(fogAt(0)).toBe(DEPTH_FOG);
      expect(fogAt(PULLED)).toBeCloseTo(1, 10);
      expect(fogAt(PUSHING)).toBeCloseTo(1, 10);
      expect(fogAt(1)).toBeCloseTo(DEPTH_FOG, 10);
      for (const [i, t] of TIMES.entries()) {
        const fog = fogAt(t);
        const before = fogAt(TIMES[i - 1] ?? 0);
        expect(fog).toBeGreaterThanOrEqual(DEPTH_FOG - 1e-9);
        expect(fog).toBeLessThanOrEqual(1 + 1e-9);
        if (t <= PULLED) expect(fog).toBeGreaterThanOrEqual(before);
        else if (t <= PUSHING) expect(fog).toBeCloseTo(1, 10);
        else expect(fog).toBeLessThanOrEqual(before);
      }
      expect(fogAt(PULLED / 2)).toBeGreaterThan((1 + DEPTH_FOG) / 2);
      expect(fogAt((1 + PUSHING) / 2)).toBeCloseTo((1 + DEPTH_FOG) / 2, 10);
    }
  });
});

describe("panRoute", () => {
  const VIEWPORTS = [
    [1920, 1080],
    [390, 844],
    [1024, 1024],
  ] as const;
  const turn = (path: number) => sectionCentre(path / SECTIONS);
  const PAIRS = [
    [0, 3],
    [0, 2],
    [1, 5],
    [2, 4],
    [5, 0],
  ] as const;
  const eye = ([x, y, z]: Vec3) => [x, y, z + REST_CAMERA[2]] as const;

  it("heads from one section sphere towards the other, Blog to Vignettes from below", () => {
    const down = panRoute(turn(0), turn(3), 1920, 1080);
    expect(down.direction).toBe("pan");
    expect(down.destination[0]).toBeCloseTo(0, 10);
    expect(down.destination[1]).toBeLessThan(0);
    const last = String(cardKeyframes(down, "leaving", FOCAL).at(-1)?.transform);
    const [, y] = /translate\(([^p]+)px, ([^p]+)px\)/.exec(last)?.slice(1).map(Number) ?? [];
    expect(y).toBeLessThan(0);
    for (const [from, to] of PAIRS) {
      const route = panRoute(turn(from), turn(to), 1920, 1080);
      const reverse = panRoute(turn(to), turn(from), 1920, 1080);
      const [dx, dy] = route.destination;
      const [ex, ey] = [turn(to)[0] - turn(from)[0], turn(to)[1] - turn(from)[1]];
      expect(dx * ey - dy * ex).toBeCloseTo(0, 10);
      expect(dx * ex + dy * ey).toBeGreaterThan(0);
      expect(reverse.destination[0]).toBeCloseTo(-dx, 10);
      expect(reverse.destination[1]).toBeCloseTo(-dy, 10);
    }
  });

  it("lasts 900ms with the sideways phases scaled to it", () => {
    const route = panRoute(turn(0), turn(2), 1920, 1080);
    expect(flightMs(route)).toBe(900);
    expect(cardKeyframes(route, "leaving", FOCAL)).toHaveLength(91);
    expect(frameAt(route, 400 / 1400).fog).toBeCloseTo(1, 10);
    expect(frameAt(route, 0).fog).toBe(DEPTH_FOG);
    expect(frameAt(route, 1).fog).toBeCloseTo(DEPTH_FOG, 10);
    for (const t of TIMES) {
      const frame = frameAt(route, t);
      expect([frame.leaving.opacity, frame.arriving.opacity]).toEqual([1, 1]);
    }
    expect(cardKeyframes(route, "arriving", FOCAL).at(-1)?.transform).toBe(
      "translate(0px, 0px) scale(1)",
    );
  });

  it("starts the destination just off-screen along its heading on every viewport", () => {
    for (const [width, height] of VIEWPORTS) {
      const longest = Math.max(width, height);
      const slope = (side: number) => (500 * side) / longest / SPHERE_FOCAL;
      const overhang = (offset: number, depth: number, side: number) =>
        Math.abs(offset) - depth * slope(side) - SPHERE_RADIUS * Math.hypot(1, slope(side));
      const outside = (camera: Vec3) => {
        const [x, y, z] = eye(camera);
        return Math.max(overhang(x, -z, width), overhang(y, -z, height));
      };
      for (const [from, to] of PAIRS) {
        const route = panRoute(turn(from), turn(to), width, height);
        expect(outside(frameAt(route, 200 / 1400).arriving.camera)).toBeGreaterThan(0);
        expect(outside(frameAt(route, 1200 / 1400).leaving.camera)).toBeGreaterThan(0);
        const [x, y] = route.destination;
        const margin = Math.max(
          overhang(x, route.eyeDistance, width),
          overhang(y, route.eyeDistance, height),
        );
        expect(margin).toBeCloseTo(0.1, 10);
      }
    }
  });
});

describe("frameAt fog on a depth flight", () => {
  it("holds the resting fog all the way forward and back", () => {
    for (const route of routes) {
      for (const t of TIMES) expect(frameAt(route, t).fog).toBe(DEPTH_FOG);
    }
  });
});
