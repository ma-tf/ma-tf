// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const STEP_MS = 70;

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
  document.body.innerHTML = "<svg data-sphere-grid><path></path><path></path></svg>";
  const path = document.querySelector("path");
  if (!path) throw new Error("sphere path missing");
  return path;
}

function step(count: number) {
  for (let i = 0; i < count; i++) {
    now += STEP_MS;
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
});
