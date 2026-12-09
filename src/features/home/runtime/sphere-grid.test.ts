// @vitest-environment happy-dom
import { DEPTH_FOG, type FlightFrame } from "@features/home/runtime/flight-path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const STEP_MS = 70;
const FRAME_STEP_MS = 16;
const STROKE_WIDTH = 0.75;
const CIRCLES = 35;

const flight = vi.hoisted(() => ({
  frame: undefined as FlightFrame | undefined,
  readAt: [] as number[],
}));

vi.mock("@features/home/runtime/flight", () => ({
  flightFrame: (time: number) => {
    flight.readAt.push(time);
    return flight.frame;
  },
}));

type FrameCallback = (time: number) => void;
type Point = readonly [number, number];
type Stroke = {
  shape: string;
  runs: Point[][];
  alpha: number;
  ink: string;
  lineWidth: number;
  transform: number[];
};
type Veil = { operation: string; alpha: number; stops: [number, string][] };
type Paint = { strokes: Stroke[]; veils: Veil[] };

class FakePath {
  runs: Point[][] = [];

  moveTo(x: number, y: number) {
    this.runs.push([[x, y]]);
  }

  lineTo(x: number, y: number) {
    this.runs.at(-1)?.push([x, y]);
  }

  get shape() {
    return this.runs.map((run) => `M ${run.map(([x, y]) => `${x} ${y}`).join(" L ")}`).join(" ");
  }
}

class FakeGradient {
  stops: [number, string][] = [];

  addColorStop(offset: number, colour: string) {
    this.stops.push([offset, colour]);
  }
}

class FakeContext {
  globalAlpha = 1;
  globalCompositeOperation = "source-over";
  fillStyle: unknown = "";
  strokeStyle = "";
  lineWidth = 1;
  paints: Paint[] = [];
  transform: number[] = [];

  setTransform(...matrix: number[]) {
    this.transform = matrix;
  }

  clearRect() {
    this.paints.push({ strokes: [], veils: [] });
  }

  stroke(path: FakePath) {
    this.paints.at(-1)?.strokes.push({
      get shape() {
        return path.shape;
      },
      runs: path.runs,
      alpha: this.globalAlpha,
      ink: this.strokeStyle,
      lineWidth: this.lineWidth,
      transform: this.transform,
    });
  }

  createRadialGradient() {
    return new FakeGradient();
  }

  fillRect() {
    this.paints.at(-1)?.veils.push({
      operation: this.globalCompositeOperation,
      alpha: this.globalAlpha,
      stops: this.fillStyle instanceof FakeGradient ? this.fillStyle.stops : [],
    });
  }
}

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  observed: Element[] = [];
  disconnected = false;
  callback: ResizeObserverCallback;

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    FakeResizeObserver.instances.push(this);
  }

  observe(target: Element) {
    this.observed.push(target);
  }

  unobserve() {}

  disconnect() {
    this.disconnected = true;
  }
}

let frames: FrameCallback[] = [];
let now = 0;
let ink = "rgb(10, 10, 10)";
let drawable = true;
let contexts = new Map<HTMLCanvasElement, FakeContext>();
let queries: { media: string; listeners: Set<() => void> }[] = [];
const originalMatchMedia = window.matchMedia.bind(window);

function setReducedMotion(matches: boolean) {
  window.matchMedia = (query: string) => {
    const listeners = new Set<() => void>();
    queries.push({ media: query, listeners });
    return {
      matches,
      media: query,
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    } as unknown as MediaQueryList;
  };
}

const resolutionQueries = () => queries.filter(({ media }) => media.startsWith("(resolution:"));

function changePixelRatio(ratio: number) {
  const query = resolutionQueries().at(-1);
  if (!query) throw new Error("resolution query missing");
  vi.stubGlobal("devicePixelRatio", ratio);
  for (const listener of query.listeners) listener();
}

function layOut(width: number, height: number) {
  for (const canvas of canvases()) {
    Object.defineProperty(canvas, "clientWidth", { configurable: true, value: width });
    Object.defineProperty(canvas, "clientHeight", { configurable: true, value: height });
  }
}

const lineWidthsOn = (canvas: HTMLCanvasElement) => [
  ...new Set(lastPaint(canvas).strokes.map(({ lineWidth }) => lineWidth)),
];

function renderSphere() {
  document.body.innerHTML =
    "<div data-grid><canvas data-sphere-grid></canvas><canvas data-sphere-grid></canvas></div>";
  const [canvas] = canvases();
  if (!canvas) throw new Error("sphere canvas missing");
  return canvas;
}

function canvases() {
  return Array.from(document.querySelectorAll<HTMLCanvasElement>("canvas[data-sphere-grid]"));
}

function contextOf(canvas: HTMLCanvasElement) {
  const context = contexts.get(canvas);
  if (!context) throw new Error("sphere context missing");
  return context;
}

const paintsOn = (canvas: HTMLCanvasElement) => contextOf(canvas).paints;

function lastPaint(canvas: HTMLCanvasElement) {
  const paint = paintsOn(canvas).at(-1);
  if (!paint) throw new Error("sphere never painted");
  return paint;
}

function spheresIn({ strokes }: Paint) {
  const spheres: { alpha: number; circles: number; shape: string }[] = [];
  for (const { alpha, shape } of strokes) {
    const sphere = spheres.at(-1);
    if (sphere?.alpha === alpha) {
      sphere.circles += 1;
      sphere.shape += ` | ${shape}`;
    } else spheres.push({ alpha, circles: 1, shape });
  }
  return spheres;
}

const spheresOn = (canvas: HTMLCanvasElement) =>
  spheresIn(lastPaint(canvas)).map(({ alpha, circles }) => [alpha, circles]);

const shapeOn = (canvas: HTMLCanvasElement) =>
  lastPaint(canvas)
    .strokes.map(({ shape }) => shape)
    .join(" | ");

function resize(canvas: HTMLCanvasElement, width: number, height: number) {
  const observer = FakeResizeObserver.instances.at(-1);
  if (!observer) throw new Error("resize observer missing");
  const entry = { target: canvas, contentRect: { width, height } };
  observer.callback(
    [entry as unknown as ResizeObserverEntry],
    observer as unknown as ResizeObserver,
  );
}

function step(count: number, stepMs = STEP_MS) {
  for (let i = 0; i < count; i++) {
    now += stepMs;
    const pending = frames;
    frames = [];
    for (const frame of pending) frame(now);
  }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const TOLERANCE = 1e-9;

async function loadDriver() {
  vi.resetModules();
  const { startSphereGrid } = await import("@features/home/runtime/sphere-grid");
  return startSphereGrid;
}

async function drawAfter(steps: number) {
  const startSphereGrid = await loadDriver();
  const canvas = renderSphere();
  const stop = startSphereGrid();
  step(steps);
  stop?.();
  return shapeOn(canvas);
}

beforeEach(() => {
  flight.frame = undefined;
  flight.readAt = [];
  frames = [];
  now = 0;
  ink = "rgb(10, 10, 10)";
  drawable = true;
  contexts = new Map();
  FakeResizeObserver.instances = [];
  queries = [];
  setReducedMotion(false);
  vi.stubGlobal("Path2D", FakePath);
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.stubGlobal("devicePixelRatio", 1);
  vi.stubGlobal("getComputedStyle", () => ({ color: ink }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (
    this: HTMLCanvasElement,
  ) {
    if (!drawable) return null;
    const context = contexts.get(this) ?? new FakeContext();
    contexts.set(this, context);
    return context as unknown as CanvasRenderingContext2D;
  } as unknown as HTMLCanvasElement["getContext"]);
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {
    frames = [];
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.matchMedia = originalMatchMedia;
  document.documentElement.removeAttribute("class");
  document.body.innerHTML = "";
});

describe("startSphereGrid", () => {
  it("does nothing when no sphere is on the page", async () => {
    const startSphereGrid = await loadDriver();

    expect(startSphereGrid()).toBeUndefined();
    expect(FakeResizeObserver.instances).toHaveLength(0);
    expect(frames).toHaveLength(0);
  });

  it("does nothing when the canvas has no drawing context", async () => {
    drawable = false;
    const startSphereGrid = await loadDriver();
    renderSphere();

    expect(startSphereGrid()).toBeUndefined();
    expect(frames).toHaveLength(0);
  });

  it("draws one fully opaque sphere on every canvas at rest", async () => {
    const startSphereGrid = await loadDriver();
    renderSphere();
    const stop = startSphereGrid();
    step(1);
    stop?.();

    const [base, spotlight] = canvases().map(lastPaint);
    expect(base?.strokes).toHaveLength(CIRCLES);
    expect(new Set(base?.strokes.map(({ alpha }) => alpha))).toEqual(new Set([1]));
    expect(new Set(base?.strokes.map(({ shape }) => shape)).size).toBe(CIRCLES);
    expect(base?.strokes.some(({ shape }) => /^M \S+ \S+ L /.test(shape))).toBe(true);
    expect(spotlight?.strokes).toEqual(base?.strokes);
  });

  it("advances the sphere as time passes", async () => {
    const early = await drawAfter(1);
    const later = await drawAfter(200);

    expect(early).toBeTruthy();
    expect(later).toBeTruthy();
    expect(later).not.toBe(early);
  });

  it("carries the rotation across a page teardown and restart", async () => {
    const continuous = await drawAfter(400);
    const fromZero = await drawAfter(1);
    const startSphereGrid = await loadDriver();
    const canvas = renderSphere();

    const firstPage = startSphereGrid();
    step(200);
    firstPage?.();
    const nextPage = startSphereGrid();
    step(1);
    const firstFrameOfNextPage = shapeOn(canvas);
    step(199);
    nextPage?.();

    expect(firstFrameOfNextPage).not.toBe(fromZero);
    expect(shapeOn(canvas)).toBe(continuous);
  }, 20_000);

  it("holds the start pose under reduced motion, drawn once with no frame scheduled", async () => {
    const moving = await drawAfter(200);
    setReducedMotion(true);
    const startSphereGrid = await loadDriver();
    const canvas = renderSphere();
    const requested = vi.mocked(window.requestAnimationFrame).mock.calls.length;
    const stop = startSphereGrid();
    step(200);
    stop?.();

    expect(window.requestAnimationFrame).toHaveBeenCalledTimes(requested);
    expect(paintsOn(canvas)).toHaveLength(1);
    expect(spheresOn(canvas)).toEqual([[1, CIRCLES]]);
    expect(shapeOn(canvas)).toBeTruthy();
    expect(shapeOn(canvas)).not.toBe(moving);
    expect(frames).toHaveLength(0);
  });

  it("draws both spheres and those it passes, each with its own opacity, at its frame's time", async () => {
    const startSphereGrid = await loadDriver();
    const canvas = renderSphere();
    const stop = startSphereGrid();
    flight.frame = {
      leaving: { camera: [0, 0, 1], opacity: 0.4 },
      arriving: { camera: [0, 0, -12], opacity: 0.7 },
      fog: DEPTH_FOG,
      passing: [{ camera: [0, 0, -5], opacity: 0.25 }],
    };
    step(1);
    stop?.();

    expect(flight.readAt.at(-1)).toBe(now);
    const [leaving, arriving, passed] = spheresIn(lastPaint(canvas));
    expect(lastPaint(canvas).strokes).toHaveLength(3 * CIRCLES);
    expect(spheresOn(canvas)).toEqual([
      [0.4, CIRCLES],
      [0.7, CIRCLES],
      [0.25, CIRCLES],
    ]);
    expect(passed?.shape).not.toBe(arriving?.shape);
    expect(leaving?.shape).toMatch(/M \S+ \S+ L /);
    expect(arriving?.shape).toMatch(/M \S+ \S+ L /);
    expect(arriving?.shape).not.toBe(leaving?.shape);
    expect(canvases().map(spheresOn)).toEqual([spheresOn(canvas), spheresOn(canvas)]);
  });

  it("skips a sphere that is fully transparent", async () => {
    const startSphereGrid = await loadDriver();
    const canvas = renderSphere();
    const stop = startSphereGrid();
    flight.frame = {
      leaving: { camera: [0, 0, 0.2], opacity: 1 },
      arriving: { camera: [0, 0, -12], opacity: 0 },
      fog: DEPTH_FOG,
      passing: [],
    };
    step(1);
    const leavingOnly = spheresOn(canvas);
    flight.frame = {
      leaving: { camera: [0, 0, 13], opacity: 0 },
      arriving: { camera: [0, 0, 0.2], opacity: 0.5 },
      fog: DEPTH_FOG,
      passing: [],
    };
    step(1);
    stop?.();

    expect(leavingOnly).toEqual([[1, CIRCLES]]);
    expect(spheresOn(canvas)).toEqual([[0.5, CIRCLES]]);
  });

  it("redraws every frame while flying and at the sway rate otherwise", async () => {
    const startSphereGrid = await loadDriver();
    const canvas = renderSphere();
    const stop = startSphereGrid();
    step(1);
    const resting = paintsOn(canvas).length;
    step(2, FRAME_STEP_MS);
    const restingNext = paintsOn(canvas).length;
    flight.frame = {
      leaving: { camera: [0, 0, 0.2], opacity: 1 },
      arriving: { camera: [0, 0, -12], opacity: 0 },
      fog: DEPTH_FOG,
      passing: [],
    };
    step(1, FRAME_STEP_MS);
    const flying = shapeOn(canvas);
    const flyingPaints = paintsOn(canvas).length;
    flight.frame = { ...flight.frame, leaving: { camera: [0, 0, 0.3], opacity: 1 } };
    step(1, FRAME_STEP_MS);
    stop?.();

    expect(resting).toBe(1);
    expect(restingNext).toBe(resting);
    expect(flyingPaints).toBe(resting + 1);
    expect(paintsOn(canvas)).toHaveLength(resting + 2);
    expect(shapeOn(canvas)).not.toBe(flying);
  });

  it("returns to a single opaque sphere on the frame the flight lands", async () => {
    const startSphereGrid = await loadDriver();
    const canvas = renderSphere();
    const stop = startSphereGrid();
    flight.frame = {
      leaving: { camera: [0, 0, 13], opacity: 0.2 },
      arriving: { camera: [0, 0, 0], opacity: 1 },
      fog: 1,
      passing: [],
    };
    step(1);
    const inFlight = paintsOn(canvas).length;
    flight.frame = undefined;
    step(1, FRAME_STEP_MS);
    stop?.();

    expect(paintsOn(canvas)).toHaveLength(inFlight + 1);
    expect(spheresOn(canvas)).toEqual([[1, CIRCLES]]);
    expect(lastPaint(canvas).veils).toHaveLength(1);
  });

  it("veils the centre with the resting depth fog", async () => {
    const startSphereGrid = await loadDriver();
    const canvas = renderSphere();
    const stop = startSphereGrid();
    step(1);
    stop?.();

    const context = contextOf(canvas);
    expect(lastPaint(canvas).veils).toEqual([
      {
        operation: "destination-in",
        alpha: 1,
        stops: [
          [0.25, `rgba(0, 0, 0, ${DEPTH_FOG})`],
          [0.7, "rgba(0, 0, 0, 1)"],
        ],
      },
    ]);
    expect(context.globalCompositeOperation).toBe("source-over");
  });

  it("thins the veil with the flight's fog and drops it once the fog has lifted", async () => {
    const startSphereGrid = await loadDriver();
    const canvas = renderSphere();
    const stop = startSphereGrid();
    const views = {
      leaving: { camera: [0, 0, -3], opacity: 0.5 },
      arriving: { camera: [8, 0, -3], opacity: 1 },
    } as const;
    flight.frame = { ...views, fog: 0.6, passing: [] };
    step(1, FRAME_STEP_MS);
    const lifting = lastPaint(canvas);
    flight.frame = { ...views, fog: 1, passing: [] };
    step(1, FRAME_STEP_MS);
    stop?.();

    expect(lifting.veils).toHaveLength(1);
    expect(lifting.veils[0]?.operation).toBe("destination-in");
    expect(lifting.veils[0]?.alpha).toBe(1);
    expect(lifting.veils[0]?.stops[0]).toEqual([0.25, "rgba(0, 0, 0, 0.6)"]);
    expect(spheresOn(canvas)).toEqual([
      [0.5, CIRCLES],
      [1, CIRCLES],
    ]);
    expect(lastPaint(canvas).veils).toHaveLength(0);
  });

  it("sizes the backing store by the device pixel ratio and redraws when a canvas resizes", async () => {
    vi.stubGlobal("devicePixelRatio", 2);
    const startSphereGrid = await loadDriver();
    const canvas = renderSphere();
    const stop = startSphereGrid();
    step(1);
    const before = paintsOn(canvas).length;
    const shape = shapeOn(canvas);

    resize(canvas, 400, 300);
    const resized = paintsOn(canvas).length;
    resize(canvas, 400, 300);
    resize(canvas, 0, 300);
    resize(document.createElement("canvas"), 640, 480);
    stop?.();

    expect(FakeResizeObserver.instances.at(-1)?.observed).toEqual(canvases());
    expect([canvas.width, canvas.height]).toEqual([800, 600]);
    expect(resized).toBe(before + 1);
    expect(paintsOn(canvas)).toHaveLength(resized);
    expect(shapeOn(canvas)).toBe(shape);
    expect(lastPaint(canvas).strokes[0]?.transform).toEqual([0.8, 0, 0, 0.8, 0, -100]);
  });

  it("splits the stroke into strands no wider than a device pixel, keeping its weight", async () => {
    setReducedMotion(true);
    const startSphereGrid = await loadDriver();
    const canvas = renderSphere();
    const stop = startSphereGrid();
    const widthsOn = () => [...new Set(lastPaint(canvas).strokes.map((each) => each.lineWidth))];
    const seen = [{ strands: 1, widths: widthsOn(), spheres: spheresOn(canvas) }];
    for (const [ratio, width, height, strands] of [
      [1, 1000, 600, 1],
      [1, 1333, 700, 1],
      [1, 1334, 700, 2],
      [1, 1920, 1080, 2],
      [1, 2880, 1620, 3],
      [2, 400, 300, 1],
      [2, 540, 960, 2],
      [3, 960, 540, 3],
      [3, 1200, 2000, 5],
    ] as const) {
      vi.stubGlobal("devicePixelRatio", ratio);
      resize(canvas, width, height);
      seen.push({ strands, widths: widthsOn(), spheres: spheresOn(canvas) });
    }
    stop?.();

    expect(paintsOn(canvas)).toHaveLength(seen.length);
    for (const { strands, widths, spheres } of seen) {
      expect(widths).toEqual([STROKE_WIDTH / strands]);
      expect((widths[0] ?? 0) * strands).toBeCloseTo(STROKE_WIDTH, 10);
      expect(spheres).toEqual([[1, CIRCLES]]);
    }
    expect([canvas.width, canvas.height]).toEqual([3600, 6000]);
    expect(lastPaint(canvas).strokes[0]?.transform).toEqual([6, 0, 0, 6, -1200, 0]);
  });

  it("draws two strands either side of the single line, half the stroke width apart", async () => {
    setReducedMotion(true);
    const startSphereGrid = await loadDriver();
    const canvas = renderSphere();
    const stop = startSphereGrid();
    resize(canvas, 1000, 600);
    const single = lastPaint(canvas).strokes;
    resize(canvas, 1920, 1080);
    const double = lastPaint(canvas).strokes;
    stop?.();

    const line = single.flatMap(({ runs }) => runs.flat());
    const near = double.flatMap(({ runs }) => runs.slice(0, runs.length / 2).flat());
    const far = double.flatMap(({ runs }) => runs.slice(runs.length / 2).flat());
    const pairs = line.map(([x, y], index) => {
      const [nearX, nearY] = near[index] ?? [NaN, NaN];
      const [farX, farY] = far[index] ?? [NaN, NaN];
      const [beforeX, beforeY] = line[index - 1] ?? [x, y];
      const [afterX, afterY] = line[index + 1] ?? [x, y];
      return {
        drift: Math.hypot((nearX + farX) / 2 - x, (nearY + farY) / 2 - y),
        gap: Math.hypot(farX - nearX, farY - nearY),
        along: (farX - nearX) * (afterX - beforeX) + (farY - nearY) * (afterY - beforeY),
      };
    });
    const share = (matches: (pair: (typeof pairs)[number]) => boolean) =>
      pairs.filter(matches).length / pairs.length;

    expect(double.map(({ runs }) => runs.length)).toEqual(
      single.map(({ runs }) => 2 * runs.length),
    );
    expect([near.length, far.length]).toEqual([line.length, line.length]);
    expect(pairs.length).toBeGreaterThan(1000);
    expect(share(({ drift }) => drift < TOLERANCE)).toBe(1);
    expect(share(({ gap }) => Math.abs(gap - STROKE_WIDTH / 2) < TOLERANCE)).toBeGreaterThan(0.9);
    expect(share(({ along }) => Math.abs(along) < TOLERANCE)).toBeGreaterThan(0.9);
  });

  it("gives canvases of different sizes their own strand count during a flight", async () => {
    const startSphereGrid = await loadDriver();
    const [base, spotlight] = [renderSphere(), canvases()[1] as HTMLCanvasElement];
    const stop = startSphereGrid();
    resize(base, 1000, 600);
    resize(spotlight, 1920, 1080);
    flight.frame = {
      leaving: { camera: [0, 0, 1], opacity: 0.4 },
      arriving: { camera: [0, 0, -12], opacity: 0.7 },
      fog: DEPTH_FOG,
      passing: [],
    };
    step(1);
    stop?.();

    const movesOn = (canvas: HTMLCanvasElement) =>
      lastPaint(canvas).strokes.map(({ runs }) => runs.length);
    const flying = [
      [0.4, CIRCLES],
      [0.7, CIRCLES],
    ];
    expect(spheresOn(base)).toEqual(flying);
    expect(spheresOn(spotlight)).toEqual(flying);
    expect(lastPaint(base).strokes.every((each) => each.lineWidth === STROKE_WIDTH)).toBe(true);
    expect(lastPaint(spotlight).strokes.every((each) => each.lineWidth === STROKE_WIDTH / 2)).toBe(
      true,
    );
    expect(movesOn(spotlight)).toEqual(movesOn(base).map((moves) => 2 * moves));
    expect(movesOn(base).some((moves) => moves > 0)).toBe(true);
  });

  it("re-fits and redraws every canvas when the device pixel ratio changes at the same size", async () => {
    const startSphereGrid = await loadDriver();
    const canvas = renderSphere();
    const stop = startSphereGrid();
    step(1);
    layOut(1000, 600);
    for (const each of canvases()) resize(each, 1000, 600);
    const before = paintsOn(canvas).length;
    const shape = shapeOn(canvas);

    changePixelRatio(2);
    const doubled = { paints: paintsOn(canvas).length, widths: lineWidthsOn(canvas) };
    const doubledSize = [canvas.width, canvas.height];
    changePixelRatio(3);
    stop?.();

    expect(lineWidthsOn(canvas)).toEqual([STROKE_WIDTH / 3]);
    expect(doubled).toEqual({ paints: before + 1, widths: [STROKE_WIDTH / 2] });
    expect(doubledSize).toEqual([2000, 1200]);
    expect([canvas.width, canvas.height]).toEqual([3000, 1800]);
    expect(paintsOn(canvas)).toHaveLength(before + 2);
    expect(canvases().map((each) => paintsOn(each).length)).toEqual([before + 2, before + 2]);
    expect(shapeOn(canvas)).not.toBe(shape);
    expect(resolutionQueries().map(({ media }) => media)).toEqual([
      "(resolution: 1dppx)",
      "(resolution: 2dppx)",
      "(resolution: 3dppx)",
    ]);
  });

  it("ignores a device pixel ratio change once torn down", async () => {
    const startSphereGrid = await loadDriver();
    const canvas = renderSphere();
    const stop = startSphereGrid();
    step(1);
    layOut(1000, 600);
    const painted = paintsOn(canvas).length;
    const query = resolutionQueries().at(-1);

    stop?.();
    changePixelRatio(2);

    expect(query?.listeners.size).toBe(0);
    expect(paintsOn(canvas)).toHaveLength(painted);
  });

  it("redraws the static pose when the device pixel ratio changes under reduced motion", async () => {
    setReducedMotion(true);
    const startSphereGrid = await loadDriver();
    const canvas = renderSphere();
    const stop = startSphereGrid();
    layOut(500, 250);
    resize(canvas, 500, 250);
    const shape = shapeOn(canvas);

    changePixelRatio(2);
    stop?.();

    expect([canvas.width, canvas.height]).toEqual([1000, 500]);
    expect(paintsOn(canvas)).toHaveLength(3);
    expect(spheresOn(canvas)).toEqual([[1, CIRCLES]]);
    expect(shapeOn(canvas)).toBe(shape);
    expect(frames).toHaveLength(0);
  });

  it("waits for the first drawing before a resize paints anything", async () => {
    const startSphereGrid = await loadDriver();
    const canvas = renderSphere();
    const stop = startSphereGrid();

    resize(canvas, 400, 300);
    const beforeFirstFrame = paintsOn(canvas).length;
    step(1);
    stop?.();

    expect([canvas.width, canvas.height]).toEqual([400, 300]);
    expect(beforeFirstFrame).toBe(0);
    expect(paintsOn(canvas)).toHaveLength(1);
  });

  it("redraws a static sphere when its canvas resizes under reduced motion", async () => {
    setReducedMotion(true);
    const startSphereGrid = await loadDriver();
    const canvas = renderSphere();
    const stop = startSphereGrid();
    const shape = shapeOn(canvas);

    resize(canvas, 500, 250);
    stop?.();

    expect(paintsOn(canvas)).toHaveLength(2);
    expect(shapeOn(canvas)).toBe(shape);
    expect(frames).toHaveLength(0);
  });

  it("picks up the new ink when the theme class changes", async () => {
    setReducedMotion(true);
    const startSphereGrid = await loadDriver();
    const canvas = renderSphere();
    const stop = startSphereGrid();
    const first = lastPaint(canvas).strokes[0]?.ink;

    document.documentElement.classList.add("dark");
    await settle();
    const unchanged = paintsOn(canvas).length;
    ink = "rgb(240, 240, 240)";
    document.documentElement.classList.remove("dark");
    await settle();
    stop?.();

    expect(first).toBe("rgb(10, 10, 10)");
    expect(unchanged).toBe(1);
    expect(paintsOn(canvas)).toHaveLength(2);
    expect(
      canvases().map((each) => [...new Set(lastPaint(each).strokes.map((stroke) => stroke.ink))]),
    ).toEqual([["rgb(240, 240, 240)"], ["rgb(240, 240, 240)"]]);
  });

  it("stops the frames and both observers when torn down", async () => {
    const startSphereGrid = await loadDriver();
    const canvas = renderSphere();
    const stop = startSphereGrid();
    step(1);
    const painted = paintsOn(canvas).length;
    const scheduled = frames.length;

    stop?.();
    ink = "rgb(240, 240, 240)";
    document.documentElement.classList.add("dark");
    await settle();
    step(5);

    expect(scheduled).toBe(1);
    expect(window.cancelAnimationFrame).toHaveBeenCalledTimes(1);
    expect(frames).toHaveLength(0);
    expect(FakeResizeObserver.instances.at(-1)?.disconnected).toBe(true);
    expect(paintsOn(canvas)).toHaveLength(painted);
  });
});
