import {
  MAX_CARD_SCALE,
  cardKeyframes,
  focalPixels,
  frameAt,
  sectionCentre,
  type FlightRole,
  type FlightRoute,
} from "@features/home/runtime/flight-path";
import { REST_CAMERA, SPHERE_RADIUS, type Vec3 } from "@features/home/runtime/sphere-geometry";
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
