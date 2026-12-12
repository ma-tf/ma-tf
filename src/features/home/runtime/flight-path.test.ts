import {
  DEPTH_FOG,
  JOSTLE_ANGLE,
  MAX_CARD_SCALE,
  MAX_FLIGHT_MS,
  MIN_FLIGHT_MS,
  cardKeyframes,
  depthRoute,
  focalPixels,
  frameAt,
  lateralRoute,
  sectionCentre,
  sidewaysSpacing,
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
const TIMES = Array.from({ length: 51 }, (_, i) => i / 50);

const VIEWPORT = { width: 1920, height: 1080 };
const centres = Array.from({ length: SECTIONS }, (_, i) => sectionCentre(i / SECTIONS));
const deeper: Vec3[] = [...centres, sectionCentre(0, 1), [0, 0, 14]];
const negate = ([x, y, z]: Vec3): Vec3 => [-x, -y, -z];
const routes = deeper.flatMap((offset) => [depthRoute(offset), depthRoute(negate(offset))]);
const between = (from: Vec3, to: Vec3): Vec3 => [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
const supplementary = (slot: number, viewport = VIEWPORT): Vec3 => [
  slot * sidewaysSpacing(viewport),
  0,
  0,
];
const HOME: Vec3 = [0, 0, 0];
const BLOG = centres[0] ?? HOME;
const POST = sectionCentre(0, 1);
const ROW = [1, 2, 3, 4].map((slot) => supplementary(slot));
const CV = supplementary(-1);
const JOURNEYS: Vec3[][] = [
  [HOME, ...ROW.slice(0, 1)],
  [BLOG, HOME, ...ROW],
  [POST, BLOG, centres[5] ?? HOME],
  [BLOG, centres[1] ?? HOME],
  [POST, BLOG, HOME, ...ROW],
  [ROW[0] ?? HOME, HOME, CV],
  [BLOG, HOME, CV],
];
const journey = ([start = HOME, ...rest]: Vec3[], viewport = VIEWPORT) => {
  const stops = rest.map((stop) => between(start, stop));
  const heading = (stops.at(-1)?.[0] ?? 0) > 0 ? "right" : "left";
  return lateralRoute(heading, stops, viewport, 0.25);
};
const laterals = JOURNEYS.flatMap((stops) => [journey(stops), journey([...stops].reverse())]);
const allRoutes: FlightRoute[] = [...routes, ...laterals];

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

  it("places a section's subpages one section depth further ahead of its sphere", () => {
    const [x, y, z] = sectionCentre(0, 1);
    expect([x, y]).toEqual([centres[0]?.[0], centres[0]?.[1]]);
    expect(z).toBe(2 * (centres[0]?.[2] ?? 0));
  });
});

describe("frameAt", () => {
  it("starts inside the sphere being left and ends inside the destination at rest", () => {
    for (const route of allRoutes) {
      expect(frameAt(route, 0).leaving.camera.map(Math.abs)).toEqual([0, 0, 0]);
      expect(frameAt(route, 1).arriving.camera.map(Math.abs)).toEqual([0, 0, 0]);
      expect(frameAt(route, 0).leaving.opacity).toBe(1);
      expect(frameAt(route, 1).arriving.opacity).toBe(1);
    }
    for (const route of routes) expect(frameAt(route, 1).leaving.opacity).toBe(0);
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
    for (const route of allRoutes) {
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
    for (const route of allRoutes) {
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
    for (const route of allRoutes) {
      const [first] = cardKeyframes(route, "leaving", FOCAL);
      const last = cardKeyframes(route, "arriving", FOCAL).at(-1);
      expect(first?.transform).toMatch(/^translate\(-?0px, -?0px\) scale\(1\)$/);
      expect(last?.transform).toMatch(/^translate\(-?0px, -?0px\) scale\(1\)$/);
    }
  });

  it("scales the travel by the viewport's larger side, as the sphere is drawn", () => {
    expect(focalPixels(1280, 800)).toBe(focalPixels(800, 1280));
    expect(focalPixels(2000, 1000)).toBe(2 * focalPixels(1000, 500));
  });
});

describe("depthRoute", () => {
  it("flies forward to a deeper place and back to a shallower one, along the offset", () => {
    for (const offset of deeper) {
      const there = depthRoute(offset);
      const back = depthRoute(negate(offset));
      expect([there.direction, back.direction]).toEqual(["forward", "back"]);
      for (const route of [there, back]) {
        const landed = frameAt(route, 1).leaving.camera;
        for (const [axis, value] of route.offset.entries()) {
          expect(landed[axis]).toBeCloseTo(value, 10);
        }
      }
    }
  });

  it("shows Blog's sphere passing on the way between the homepage and a post", () => {
    for (const route of [
      depthRoute(POST, [BLOG]),
      depthRoute(between(POST, HOME), [between(POST, BLOG)]),
    ]) {
      const seen = TIMES.map((t) => frameAt(route, t).passing[0]?.opacity ?? 0);
      expect(seen[0]).toBe(0);
      expect(seen.at(-1)).toBe(0);
      expect(Math.max(...seen)).toBe(1);
    }
  });

  it("takes longer the deeper it flies, from the shortest flight up", () => {
    const section = depthRoute(centres[0] ?? [0, 0, 0]);
    const post = depthRoute(sectionCentre(0, 1));
    expect(section.ms).toBe(MIN_FLIGHT_MS);
    expect(post.ms).toBeGreaterThan(section.ms);
    expect(post.ms).toBeLessThan(MAX_FLIGHT_MS);
    expect(depthRoute(negate(sectionCentre(0, 1))).ms).toBe(post.ms);
  });
});

describe("lateralRoute", () => {
  const VIEWPORTS = [
    [1920, 1080],
    [390, 844],
    [3440, 1440],
    [1024, 1024],
  ] as const;
  const eye = ([x, , z]: Vec3) => [x, z + REST_CAMERA[2]] as const;
  const sideways = (direction: "right" | "left", width: number, height: number) => {
    const spacing = sidewaysSpacing({ width, height });
    const stop: Vec3 = [direction === "right" ? spacing : -spacing, 0, 0];
    return lateralRoute(direction, [stop], { width, height });
  };
  it("shows the whole sphere centred at the end of the pull-back, within the shorter side", () => {
    for (const [width, height] of VIEWPORTS) {
      const route = sideways("right", width, height);
      const [x, z] = eye(frameAt(route, route.pulled).leaving.camera);
      const radius =
        (SPHERE_FOCAL * SPHERE_RADIUS) / Math.sqrt(z * z - SPHERE_RADIUS * SPHERE_RADIUS);
      const visible = (500 * Math.min(width, height)) / Math.max(width, height);
      expect(radius / visible).toBeCloseTo(0.85, 2);
      expect(Math.abs(x / route.offset[0])).toBeLessThan(0.02);
    }
  });

  it("shrinks the card visibly within the first few frames", () => {
    for (const [width, height] of VIEWPORTS) {
      const route = sideways("right", width, height);
      const keyframes = cardKeyframes(route, "leaving", focalPixels(width, height));
      expect(scaleOf(keyframes[6] ?? {})).toBeLessThan(0.9);
    }
  });

  it("keeps the destination off-screen until the pull-back ends and the origin from the push", () => {
    for (const [width, height] of VIEWPORTS) {
      const half = (500 * width) / Math.max(width, height) / SPHERE_FOCAL;
      const overhang = (camera: Vec3) => {
        const [x, z] = eye(camera);
        return Math.abs(x) - Math.abs(z) * half - SPHERE_RADIUS * Math.hypot(1, half);
      };
      for (const direction of ["right", "left"] as const) {
        const route = sideways(direction, width, height);
        expect(overhang(frameAt(route, route.pulled).arriving.camera)).toBeGreaterThan(0);
        expect(overhang(frameAt(route, route.pushing).leaving.camera)).toBeGreaterThan(0);
      }
    }
  });

  it("starts and lands at rest, fully visible at one depth, and mirrors left and right", () => {
    const right = sideways("right", 1920, 1080);
    const left = sideways("left", 1920, 1080);
    expect(left.offset[0]).toBe(-right.offset[0]);
    expect(left.ms).toBe(right.ms);
    for (const t of TIMES) {
      const frame = frameAt(right, t);
      expect([frame.leaving.opacity, frame.arriving.opacity]).toEqual([1, 1]);
      expect(frame.leaving.camera[2]).toBeLessThanOrEqual(1e-9);
    }
  });

  it("passes in front of each sphere on the way, pulled back, and lands exactly", () => {
    for (const route of laterals) {
      const lift = Math.hypot(1, 1 / (0.85 * ((500 * 1080) / 1920 / 400))) + REST_CAMERA[2];
      expect(route.passes).toHaveLength(route.passing.length);
      for (const [i, centre] of route.passing.entries()) {
        const camera = frameAt(route, route.passes[i] ?? 0).leaving.camera;
        expect(Math.hypot(camera[0] - centre[0], camera[1] - centre[1])).toBeLessThan(0.05);
        expect(camera[2]).toBeCloseTo(centre[2] - lift, 1);
      }
      const landed = frameAt(route, 1).leaving.camera;
      for (const [axis, value] of route.offset.entries()) expect(landed[axis]).toBe(value);
    }
  });

  it("fades a passing sphere in on approach and out before landing, with no card", () => {
    const wide = { width: 2560, height: 600 };
    const wideRoute = journey([BLOG, HOME, supplementary(1, wide)], wide);
    for (const route of [...laterals.filter(({ passing }) => passing.length > 0), wideRoute]) {
      expect(frameAt(route, 0).passing.map(({ opacity }) => opacity)).toEqual(
        route.passing.map(() => 0),
      );
      expect(frameAt(route, 1).passing.map(({ opacity }) => opacity)).toEqual(
        route.passing.map(() => 0),
      );
      for (const [i, time] of route.passes.entries()) {
        expect(frameAt(route, time).passing[i]?.opacity).toBe(1);
      }
    }
  });

  it("fades the page spheres out once far away on a long run, as it does a passing one", () => {
    const route = journey([BLOG, HOME, ...ROW]);
    const frames = TIMES.map((t) => frameAt(route, t));
    const middle = frames.slice(
      Math.ceil(frames.length * 0.375),
      Math.floor(frames.length * 0.62) + 1,
    );

    expect(frames[0]?.leaving.opacity).toBe(1);
    expect(frames.at(-1)?.arriving.opacity).toBe(1);
    expect(middle.every(({ leaving, arriving }) => leaving.opacity + arriving.opacity === 0)).toBe(
      true,
    );
  });

  it("speeds up from a moving start, cruises, and slows to a stop", () => {
    const h = 0.005;
    for (const route of laterals) {
      const speed = (t: number) =>
        Math.hypot(
          ...frameAt(route, t + h).leaving.camera.map(
            (axis, i) => axis - (frameAt(route, t).leaving.camera[i] ?? 0),
          ),
        );
      const cruise = Math.max(...TIMES.slice(12, 38).map(speed));
      expect(speed(0)).toBeGreaterThan(0);
      expect(speed(0)).toBeLessThan(cruise / 2);
      expect(speed(1 - h)).toBeLessThan(speed(0));
    }
  });

  const speedsOf = ({ clock }: { clock: readonly number[] }) =>
    clock.slice(1).map((time, i) => 1 / (clock.length - 1) / (time - (clock[i] ?? 0)));

  const H = 1e-4;
  const velocity = (route: FlightRoute, t: number): Vec3 => {
    const [a, b] = [frameAt(route, t - H).leaving.camera, frameAt(route, t + H).leaving.camera];
    return [(b[0] - a[0]) / (2 * H), (b[1] - a[1]) / (2 * H), (b[2] - a[2]) / (2 * H)];
  };
  const speedOf = (route: FlightRoute, t: number) => Math.hypot(...velocity(route, t));

  it("flies through every waypoint without a jump in the camera's velocity", () => {
    for (const route of laterals) {
      const peak = Math.max(...TIMES.slice(1, -1).map((t) => speedOf(route, t)));
      for (const time of [route.pulled, ...route.passes, route.pushing]) {
        const before = velocity(route, time - 3 * H);
        const after = velocity(route, time + 3 * H);
        const jump = Math.hypot(...before.map((axis, i) => axis - (after[i] ?? 0)));
        expect(jump / peak).toBeLessThan(0.03);
      }
    }
  });

  it("brakes for a sharp corner and accelerates out of it", () => {
    for (const stops of [
      [BLOG, HOME, supplementary(1)],
      [BLOG, HOME, ...ROW],
      [POST, BLOG, centres[5] ?? HOME],
    ]) {
      const route = journey(stops);
      const corner = route.passes[route.corners.findIndex(({ dip }) => dip > 0.5)] ?? 0;
      const slowest = speedOf(route, corner);
      const near = Array.from({ length: 13 }, (_, i) => speedOf(route, corner + (i - 6) * 0.005));
      expect(slowest).toBeLessThan(1.05 * Math.min(...near));
      const peak = Math.max(...TIMES.slice(1, -1).map((t) => speedOf(route, t)));
      expect(slowest / peak).toBeLessThan(0.35);
      const fastest = (from: number, to: number) =>
        Math.max(...TIMES.filter((t) => t > from && t < to).map((t) => speedOf(route, t)));
      expect(fastest(0.01, corner - 0.05)).toBeGreaterThan(2 * slowest);
      expect(fastest(corner + 0.05, corner + 0.25)).toBeGreaterThan(2 * slowest);
    }
  });

  it("keeps cruising past spheres in a straight line along the row", () => {
    const route = journey([BLOG, HOME, ...ROW]);
    const row = route.corners.slice(1);
    expect(row.map(({ dip }) => dip)).toEqual(row.map(() => 0));
    const cruise = Math.max(...speedsOf(route));
    const speeds = speedsOf(route);
    const about = Math.round((row[0]?.mark ?? 0) * speeds.length);
    expect((speeds[about] ?? 0) / cruise).toBeGreaterThan(0.95);
    const straight = journey([HOME, ...ROW]);
    expect(straight.corners.every(({ dip }) => dip === 0)).toBe(true);
  });

  it("calms the jostle at a corner, with the speed", () => {
    const route = journey([BLOG, HOME, supplementary(1)]);
    const other = { ...route, seed: 0.75 };
    const at = route.passes[0] ?? 0;
    const shift = (t: number) =>
      Math.hypot(
        ...frameAt(route, t).leaving.camera.map(
          (axis, i) => axis - (frameAt(other, t).leaving.camera[i] ?? 0),
        ),
      );
    const pulled = Math.hypot(1, 1 / (0.85 * ((500 * 1080) / 1920 / 400)));
    expect(shift(at)).toBeLessThan(2 * Math.SQRT2 * JOSTLE_ANGLE * pulled * 0.3);
    expect(shift(at)).toBeGreaterThan(0);
  });

  it("runs straight through the homepage between About and CV without braking", () => {
    const route = journey([ROW[0] ?? HOME, HOME, CV]);
    expect(route.direction).toBe("left");
    expect(route.passing).toEqual([between(ROW[0] ?? HOME, HOME)]);
    expect(route.corners.map(({ dip }) => dip)).toEqual([0]);
    const turned = journey([BLOG, HOME, CV]);
    expect(turned.corners[0]?.dip).toBeGreaterThan(0.5);
  });

  it("keeps a move to the next sphere in the row at 1380ms on a desktop and 1120ms on a phone", () => {
    for (const [viewport, ms] of [
      [VIEWPORT, 1380],
      [{ width: 390, height: 664 }, 1120],
    ] as const) {
      const [about, contact, cv] = [1, 2, -1].map((slot) => supplementary(slot, viewport));
      expect(journey([HOME, about ?? HOME], viewport).ms).toBe(ms);
      expect(journey([HOME, cv ?? HOME], viewport).ms).toBe(ms);
      expect(journey([about ?? HOME, contact ?? HOME], viewport).ms).toBe(ms);
    }
  });

  it("adds 100–250ms, less each time, for each further sphere along the row", () => {
    for (const viewport of [VIEWPORT, { width: 390, height: 664 }, { width: 390, height: 844 }]) {
      const row = [1, 2, 3, 4].map((slot) => supplementary(slot, viewport));
      const along = [1, 2, 3, 4].map(
        (count) => journey([HOME, ...row.slice(0, count)], viewport).ms,
      );
      const extra = along.slice(1).map((ms, i) => ms - (along[i] ?? 0));
      for (const [i, ms] of extra.entries()) {
        expect(ms).toBeGreaterThanOrEqual(100);
        expect(ms).toBeLessThanOrEqual(250);
        if (i > 0) expect(ms).toBeLessThanOrEqual(extra[i - 1] ?? 0);
      }
    }
  });

  it("times every flight within its limits, longer for every sphere it passes", () => {
    for (const route of [...laterals, ...routes]) {
      expect(route.ms).toBeGreaterThanOrEqual(MIN_FLIGHT_MS);
      expect(route.ms).toBeLessThanOrEqual(MAX_FLIGHT_MS);
      expect(route.ms % 10).toBe(0);
    }
    const homeAbout = sideways("right", 1920, 1080);
    expect(homeAbout.ms).toBeGreaterThan(1300);
    expect(homeAbout.ms).toBeLessThan(1500);
    const blogAbout = journey([BLOG, HOME, supplementary(1)]);
    expect(blogAbout.ms).toBeGreaterThan(homeAbout.ms);
    expect(journey([BLOG, HOME, ...ROW]).ms).toBeGreaterThanOrEqual(blogAbout.ms);
    const phone = { width: 390, height: 844 };
    expect(journey([BLOG, centres[1] ?? HOME], phone).ms).toBeLessThan(MAX_FLIGHT_MS);
  });

  it("lifts the fog for the pan and restores it on landing", () => {
    expect(DEPTH_FOG).toBe(0.3);
    for (const route of laterals) {
      const { pulled, pushing } = route;
      const fogAt = (t: number) => frameAt(route, t).fog;
      expect(fogAt(0)).toBe(DEPTH_FOG);
      expect(fogAt(pulled)).toBeCloseTo(1, 6);
      expect(fogAt(pushing)).toBeCloseTo(1, 6);
      expect(fogAt(1)).toBe(DEPTH_FOG);
      for (const [i, t] of TIMES.entries()) {
        const fog = fogAt(t);
        const before = fogAt(TIMES[i - 1] ?? 0);
        expect(fog).toBeGreaterThanOrEqual(DEPTH_FOG - 1e-9);
        expect(fog).toBeLessThanOrEqual(1 + 1e-9);
        if (t <= pulled) expect(fog).toBeGreaterThanOrEqual(before);
        else if (t <= pushing) expect(fog).toBeCloseTo(1, 6);
        else expect(fog).toBeLessThanOrEqual(before);
      }
    }
  });

  it("pans across the ring, Blog to Vignettes from below and to a neighbour 3.4 away", () => {
    const down = journey([BLOG, centres[3] ?? HOME]);
    expect(down.offset[0]).toBeCloseTo(0, 10);
    expect(down.offset[1]).toBeLessThan(0);
    const last = String(cardKeyframes(down, "leaving", FOCAL).at(-1)?.transform);
    const [, y] = /translate\(([^p]+)px, ([^p]+)px\)/.exec(last)?.slice(1).map(Number) ?? [];
    expect(y).toBeLessThan(0);
    const neighbour = journey([BLOG, centres[1] ?? HOME]);
    expect(Math.hypot(neighbour.offset[0], neighbour.offset[1])).toBeCloseTo(3.4, 10);
    expect(neighbour.ms).toBeLessThan(down.ms);
  });
});

describe("jostle", () => {
  const translation = (keyframe: Keyframe | undefined) =>
    (/translate\(([^p]+)px, ([^p]+)px\)/.exec(String(keyframe?.transform))?.slice(1) ?? []).map(
      Number,
    );

  it("shakes cards on screen and spheres together by a few pixels, still at both ends", () => {
    const focal = focalPixels(1920, 1080);
    for (const route of allRoutes) {
      const calm = { ...route, seed: 0.5 };
      const shaken = cardKeyframes(route, "leaving", focal);
      const other = cardKeyframes(calm, "leaving", focal);
      expect(shaken[0]).toEqual(other[0]);
      expect(shaken.at(-1)).toEqual(other.at(-1));
      expect(frameAt(route, 0.5).leaving.camera).not.toEqual(frameAt(calm, 0.5).leaving.camera);
      for (const [i, keyframe] of shaken.entries()) {
        const [x = 0, y = 0] = translation(keyframe);
        if (keyframe.opacity === 0 || Math.abs(x) > 960 || Math.abs(y) > 540) continue;
        const [ox = 0, oy = 0] = translation(other[i]);
        expect(Math.hypot(x - ox, y - oy)).toBeLessThan(2 * Math.SQRT2 * JOSTLE_ANGLE * focal);
      }
      expect(cardKeyframes(route, "leaving", focal)).toEqual(shaken);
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
