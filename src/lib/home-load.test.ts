import {
  HOME_FRAGMENT_START_MS,
  HOME_LOAD_MS,
  HOME_RESOLVE_MS,
  HOME_RESOLVE_START_MS,
  HOME_RESOLVE_STEP_MS,
  HOME_TITLE_LETTERS,
  HOME_TITLE_FLICKER_MS,
  HOME_TITLE_START_MS,
  HOME_TITLE_STEP_MS,
  resolveSpan,
  startAfterHomeLoad,
} from "@lib/home-load";
import { sections } from "@lib/page-inventory";
// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

function mockReduced(matches: boolean) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) => ({ matches, media: query }) as unknown as MediaQueryList,
  );
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete document.documentElement.dataset.motion;
  delete document.documentElement.dataset.flight;
});

describe("home load", () => {
  it("starts the resolve when the last title has finished flickering", () => {
    const lastStart = HOME_TITLE_START_MS + (sections.length - 1) * HOME_TITLE_STEP_MS;
    expect(HOME_RESOLVE_START_MS).toBe(lastStart + HOME_TITLE_FLICKER_MS);
    expect(HOME_RESOLVE_START_MS).toBe(2150);
  });

  it("ends when the last title letter has resolved", () => {
    const lastLetter = HOME_RESOLVE_START_MS + (HOME_TITLE_LETTERS - 1) * HOME_RESOLVE_STEP_MS;
    expect(HOME_LOAD_MS).toBe(lastLetter + HOME_RESOLVE_MS);
    expect(HOME_LOAD_MS).toBe(3120);
    expect(HOME_FRAGMENT_START_MS).toBe(4120);
  });

  it("keeps the resolve inside the motion timing budget", () => {
    expect(HOME_RESOLVE_MS).toBeLessThanOrEqual(150);
    expect(HOME_RESOLVE_STEP_MS).toBe(20);
    expect(resolveSpan(0)).toBe(0);
    expect(resolveSpan(1)).toBe(HOME_RESOLVE_MS);
  });

  it("waits for the whole sequence by default", () => {
    mockReduced(false);
    vi.useFakeTimers();
    const start = vi.fn();
    startAfterHomeLoad(start);
    vi.advanceTimersByTime(HOME_FRAGMENT_START_MS - 1);
    expect(start).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(start).toHaveBeenCalledOnce();
  });

  it("counts the sequence from the flight's landing", async () => {
    mockReduced(false);
    vi.useFakeTimers();
    document.documentElement.dataset.flight = "back";
    const start = vi.fn();
    startAfterHomeLoad(start);
    await vi.advanceTimersByTimeAsync(HOME_FRAGMENT_START_MS);
    expect(start).not.toHaveBeenCalled();

    delete document.documentElement.dataset.flight;
    await vi.advanceTimersByTimeAsync(HOME_FRAGMENT_START_MS - 1);
    expect(start).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(start).toHaveBeenCalledOnce();
  });

  it("cancels a pending start and forwards the started cleanup", () => {
    mockReduced(false);
    vi.useFakeTimers();
    const start = vi.fn();
    startAfterHomeLoad(start)();
    vi.advanceTimersByTime(HOME_FRAGMENT_START_MS);
    expect(start).not.toHaveBeenCalled();

    const stop = vi.fn();
    const cleanup = startAfterHomeLoad(() => stop);
    vi.advanceTimersByTime(HOME_FRAGMENT_START_MS);
    cleanup();
    expect(stop).toHaveBeenCalledOnce();
  });

  it("starts immediately under reduced motion", () => {
    mockReduced(true);
    const start = vi.fn();
    startAfterHomeLoad(start);
    expect(start).toHaveBeenCalledOnce();
  });

  it("starts immediately on a revisit or skip", () => {
    mockReduced(false);
    for (const motion of ["revisit", "skipped"]) {
      document.documentElement.dataset.motion = motion;
      const start = vi.fn();
      startAfterHomeLoad(start);
      expect(start).toHaveBeenCalledOnce();
    }
  });
});
