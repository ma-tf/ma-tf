import {
  REST_CAMERA,
  SPHERE_START_ANGLE,
  offsetStrand,
  orientPoint,
  sketchSphere,
  projectPoint,
  swayCamera,
  traceSphere,
  type Vec3,
} from "@features/home/runtime/sphere-geometry";
import { describe, expect, it } from "vite-plus/test";

type Step = readonly ["moveTo" | "lineTo", number, number];

const CIRCLE_COUNT = 35;
const POINTS_PER_CIRCLE = 91;
const CLAMP_MIN = -800;
const CLAMP_MAX = 1800;
const OUTSIDE: Vec3 = [0, 0, -5];
const PAST: Vec3 = [0, 0, 5];

function traceCircles(theta: number, camera?: Vec3) {
  const circles: Step[][] = [];
  const penFor = () => {
    const steps: Step[] = [];
    circles.push(steps);
    return {
      moveTo: (x: number, y: number) => void steps.push(["moveTo", x, y]),
      lineTo: (x: number, y: number) => void steps.push(["lineTo", x, y]),
    };
  };
  if (camera) traceSphere(penFor, theta, camera);
  else traceSphere(penFor, theta);
  return circles;
}

const trace = (theta: number, camera?: Vec3) => traceCircles(theta, camera).flat();

const moves = (steps: readonly Step[]) => steps.filter(([kind]) => kind === "moveTo");

const strandSteps = (run: readonly number[], offset: number) => {
  const steps: Step[] = [];
  offsetStrand(
    {
      moveTo: (x, y) => void steps.push(["moveTo", x, y]),
      lineTo: (x, y) => void steps.push(["lineTo", x, y]),
    },
    run,
    offset,
  );
  return steps;
};

describe("sphere geometry", () => {
  it("asks for one pen per circle, whatever the angle or camera", () => {
    for (const theta of [0, 0.5, 1, Math.PI, 4.2, Math.PI * 2]) {
      for (const camera of [REST_CAMERA, OUTSIDE, PAST, swayCamera(20_000)]) {
        expect(traceCircles(theta, camera)).toHaveLength(CIRCLE_COUNT);
      }
    }
    expect(traceCircles(SPHERE_START_ANGLE)).toHaveLength(CIRCLE_COUNT);
  });

  it("traces each whole circle as a single unbroken run across a full turn", () => {
    for (const theta of [0, 0.5, 1, Math.PI, 4.2, Math.PI * 2]) {
      for (const circle of traceCircles(theta, OUTSIDE)) {
        expect(circle).toHaveLength(POINTS_PER_CIRCLE);
        expect(moves(circle)).toHaveLength(1);
        expect(circle[0]?.[0]).toBe("moveTo");
        expect(circle.at(-1)?.slice(1)).toEqual(circle[0]?.slice(1));
      }
    }
  });

  it("gives every circle its own shape", () => {
    const shapes = traceCircles(SPHERE_START_ANGLE, OUTSIDE).map((circle) => circle.join(" "));
    expect(new Set(shapes).size).toBe(CIRCLE_COUNT);
  });

  it("starts every run with a move before drawing any line", () => {
    for (const camera of [REST_CAMERA, OUTSIDE, swayCamera(20_000)]) {
      const circles = traceCircles(SPHERE_START_ANGLE, camera);
      for (const circle of circles) {
        if (circle.length > 0) expect(circle[0]?.[0]).toBe("moveTo");
      }
      expect(circles.flat().some(([kind]) => kind === "lineTo")).toBe(true);
    }
  });

  it("breaks a run where the sphere passes behind the camera", () => {
    const whole = traceCircles(SPHERE_START_ANGLE, OUTSIDE);
    const inside = traceCircles(SPHERE_START_ANGLE);

    expect(inside.flat().length).toBeGreaterThan(0);
    expect(inside.flat().length).toBeLessThan(whole.flat().length);
    expect(inside.some((circle) => moves(circle).length > 1)).toBe(true);
    expect(trace(SPHERE_START_ANGLE, PAST)).toEqual([]);
  });

  it("uses the rest camera unless told otherwise", () => {
    expect(trace(SPHERE_START_ANGLE)).toEqual(trace(SPHERE_START_ANGLE, REST_CAMERA));
  });

  it("keeps every coordinate within the clamp range, even from inside the sphere", () => {
    const near: Vec3 = [0.4, 0.3, -0.85];
    const coordinates = [trace(0), trace(SPHERE_START_ANGLE, near), trace(2.4, near)]
      .flat()
      .flatMap(([, x, y]) => [x, y]);

    expect(Math.min(...coordinates)).toBeGreaterThanOrEqual(CLAMP_MIN);
    expect(Math.max(...coordinates)).toBeLessThanOrEqual(CLAMP_MAX);
    expect(Math.max(...coordinates)).toBe(CLAMP_MAX);
  });

  it("preserves unit radius under orientation", () => {
    for (const theta of [0, 0.7, 2.1, 5.9]) {
      const [x, y, z] = orientPoint([0.6, 0.8, 0], theta);
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 10);
    }
  });

  it("culls points behind the camera", () => {
    expect(projectPoint([0, 0, -1])).toBeNull();
    expect(projectPoint([0, 0, 1])).not.toBeNull();
  });

  it("returns to its start after a full turn", () => {
    expect(trace(Math.PI * 2)).toEqual(trace(0));
    expect(trace(SPHERE_START_ANGLE + Math.PI * 2)).toEqual(trace(SPHERE_START_ANGLE));
  });

  it("moves the camera with the sway clock", () => {
    const [x0, y0] = swayCamera(0);
    const [x1, y1] = swayCamera(20_000);
    expect(x0).not.toBe(x1);
    expect(y0).not.toBe(y1);
    expect(trace(0, swayCamera(20_000))).not.toEqual(trace(0, swayCamera(0)));
  });

  it("keeps the sway camera at the rest depth", () => {
    expect(swayCamera(20_000)[2]).toBe(REST_CAMERA[2]);
  });

  it("draws a nearer sphere larger as the camera moves towards it", () => {
    const [x, y, z] = REST_CAMERA;
    const near = projectPoint([1, 0, 0], [x, y, z + 0.3]);
    const rest = projectPoint([1, 0, 0]);
    expect(near?.[0]).toBeGreaterThan(rest?.[0] ?? Infinity);
  });

  it("pins the poles while meridians sweep in axial mode", () => {
    for (const theta of [0, 0.9, 2.4]) {
      const [x, y, z] = orientPoint([0, 1, 0], theta);
      const [ex, ey, ez] = orientPoint([0, 1, 0], 0);
      expect(x).toBeCloseTo(ex, 10);
      expect(y).toBeCloseTo(ey, 10);
      expect(z).toBeCloseTo(ez, 10);
    }
    expect(trace(1.1)).not.toEqual(trace(0));
  });
});

describe("sketchSphere", () => {
  it("records the trace as one list of runs per circle", () => {
    for (const camera of [OUTSIDE, REST_CAMERA]) {
      const traced = traceCircles(SPHERE_START_ANGLE, camera);
      const sketched = sketchSphere(SPHERE_START_ANGLE, camera);

      expect(sketched.map((runs) => runs.length)).toEqual(
        traced.map((circle) => moves(circle).length),
      );
      expect(sketched.map((runs) => runs.flat())).toEqual(
        traced.map((circle) => circle.flatMap(([, x, y]) => [x, y])),
      );
    }
  });
});

describe("offsetStrand", () => {
  it("retraces the run when the offset is zero", () => {
    expect(strandSteps([0, 0, 10, 0, 20, 5], 0)).toEqual([
      ["moveTo", 0, 0],
      ["lineTo", 10, 0],
      ["lineTo", 20, 5],
    ]);
  });

  it("shifts a horizontal run along its normal", () => {
    expect(strandSteps([0, 0, 10, 0, 20, 0], 2)).toEqual([
      ["moveTo", 0, 2],
      ["lineTo", 10, 2],
      ["lineTo", 20, 2],
    ]);
  });

  it("shifts a vertical run to the other side for a negative offset", () => {
    expect(strandSteps([0, 0, 0, 10], -1)).toEqual([
      ["moveTo", 1, 0],
      ["lineTo", 1, 10],
    ]);
  });

  it("leaves a single point where it is", () => {
    expect(strandSteps([5, 5], 3)).toEqual([["moveTo", 5, 5]]);
  });
});
