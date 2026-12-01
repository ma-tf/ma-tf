// @vitest-environment happy-dom
import type { FlightFrame } from "@features/home/runtime/flight-path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const STEP_MS = 70;
const FRAME_STEP_MS = 16;

const flight = vi.hoisted(() => ({ frame: undefined as FlightFrame | undefined }));

vi.mock("@features/home/runtime/flight", () => ({ flightFrame: () => flight.frame }));

type FrameCallback = (time: number) => void;

let frames: FrameCallback[] = [];
let now = 0;
const originalMatchMedia = window.matchMedia.bind(window);

function setReducedMotion(matches: boolean) {
  window.matchMedia = (query: string) =>
    ({
      matches,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }) as unknown as MediaQueryList;
}

function renderSphere() {
  document.body.innerHTML = [
    "<svg data-sphere-grid>",
    "<g data-sphere-leaving><path></path><path></path></g>",
    "<g data-sphere-arriving><path></path><path></path></g>",
    "</svg>",
  ].join("");
  const path = document.querySelector("[data-sphere-leaving] path");
  if (!path) throw new Error("sphere path missing");
  return path;
}

function step(count: number, stepMs = STEP_MS) {
  for (let i = 0; i < count; i++) {
    now += stepMs;
    const pending = frames;
    frames = [];
    for (const frame of pending) frame(now);
  }
}

async function loadDriver() {
  vi.resetModules();
  const { startSphereGrid } = await import("@features/home/runtime/sphere-grid");
  return startSphereGrid;
}

async function drawAfter(steps: number) {
  const startSphereGrid = await loadDriver();
  const path = renderSphere();
  const stop = startSphereGrid();
  step(steps);
  stop?.();
  return path.getAttribute("d");
}

beforeEach(() => {
  flight.frame = undefined;
  frames = [];
  now = 0;
  setReducedMotion(false);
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
  window.matchMedia = originalMatchMedia;
  document.body.innerHTML = "";
});

describe("startSphereGrid", () => {
  it("does nothing when no sphere is on the page", async () => {
    const startSphereGrid = await loadDriver();

    expect(startSphereGrid()).toBeUndefined();
  });

  it("advances the paths as time passes", async () => {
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
    const path = renderSphere();

    const firstPage = startSphereGrid();
    step(200);
    firstPage?.();
    const nextPage = startSphereGrid();
    step(1);
    const firstFrameOfNextPage = path.getAttribute("d");
    step(199);
    nextPage?.();

    expect(firstFrameOfNextPage).not.toBe(fromZero);
    expect(path.getAttribute("d")).toBe(continuous);
  });

  it("holds the start pose under reduced motion", async () => {
    const moving = await drawAfter(200);
    setReducedMotion(true);
    const still = await drawAfter(200);

    expect(still).toBeTruthy();
    expect(still).not.toBe(moving);
    expect(frames).toHaveLength(0);
  });

  it("draws the destination sphere with its own opacity during a flight", async () => {
    const startSphereGrid = await loadDriver();
    renderSphere();
    const stop = startSphereGrid();
    flight.frame = {
      leaving: { camera: [0, 0, 1], opacity: 0.4 },
      arriving: { camera: [0, 0, -12], opacity: 0.7 },
    };
    step(1);
    stop?.();

    const leaving = document.querySelector("[data-sphere-leaving]");
    const arriving = document.querySelector("[data-sphere-arriving]");
    expect(leaving?.getAttribute("opacity")).toBe("0.4");
    expect(arriving?.getAttribute("opacity")).toBe("0.7");
    expect(arriving?.querySelector("path")?.getAttribute("d")).toBeTruthy();
  });

  it("redraws every frame while flying and at the sway rate otherwise", async () => {
    const startSphereGrid = await loadDriver();
    const path = renderSphere();
    const stop = startSphereGrid();
    step(1, FRAME_STEP_MS);
    const resting = path.getAttribute("d");
    step(1, FRAME_STEP_MS);
    const restingNext = path.getAttribute("d");
    flight.frame = {
      leaving: { camera: [0, 0, 0.2], opacity: 1 },
      arriving: { camera: [0, 0, -12], opacity: 0 },
    };
    step(1, FRAME_STEP_MS);
    const flying = path.getAttribute("d");
    flight.frame = { ...flight.frame, leaving: { camera: [0, 0, 0.3], opacity: 1 } };
    step(1, FRAME_STEP_MS);
    stop?.();

    expect(restingNext).toBe(resting);
    expect(flying).not.toBe(restingNext);
    expect(path.getAttribute("d")).not.toBe(flying);
  });

  it("hides the destination sphere once the flight lands", async () => {
    const startSphereGrid = await loadDriver();
    renderSphere();
    const stop = startSphereGrid();
    flight.frame = {
      leaving: { camera: [0, 0, 13], opacity: 0 },
      arriving: { camera: [0, 0, 0], opacity: 1 },
    };
    step(1);
    flight.frame = undefined;
    step(1, FRAME_STEP_MS);
    stop?.();

    const leaving = document.querySelector("[data-sphere-leaving]");
    const arriving = document.querySelector("[data-sphere-arriving]");
    expect(leaving?.getAttribute("opacity")).toBe("1");
    expect(arriving?.getAttribute("opacity")).toBe("0");
    expect(arriving?.querySelector("path")?.hasAttribute("d")).toBe(false);
    expect(leaving?.querySelector("path")?.getAttribute("d")).toBeTruthy();
  });

  it("starts with the destination sphere hidden, even if a page left it drawn", async () => {
    const startSphereGrid = await loadDriver();
    renderSphere();
    const arriving = document.querySelector("[data-sphere-arriving]");
    arriving?.querySelector("path")?.setAttribute("d", "M 0 0 L 1 1");
    arriving?.setAttribute("opacity", "1");

    const stop = startSphereGrid();
    stop?.();

    expect(arriving?.getAttribute("opacity")).toBe("0");
    expect(arriving?.querySelector("path")?.hasAttribute("d")).toBe(false);
  });
});
