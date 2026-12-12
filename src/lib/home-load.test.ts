import { HOME_FRAGMENT_START_MS, startAfterHomeLoad } from "@lib/home-load";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

let reduced = false;

beforeEach(() => {
  reduced = false;
  vi.stubGlobal("document", {
    documentElement: { dataset: {}, hasAttribute: () => false },
  });
  vi.stubGlobal("window", {
    matchMedia: (query: string) =>
      ({ matches: reduced, media: query }) as unknown as MediaQueryList,
    setTimeout: (callback: () => void, ms?: number) => globalThis.setTimeout(callback, ms),
    clearTimeout: (id?: ReturnType<typeof setTimeout>) => globalThis.clearTimeout(id),
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("home load", () => {
  it("waits for the whole sequence by default", () => {
    vi.useFakeTimers();
    const start = vi.fn();
    startAfterHomeLoad(start);
    vi.advanceTimersByTime(HOME_FRAGMENT_START_MS - 1);
    expect(start).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(start).toHaveBeenCalledOnce();
  });

  it("starts immediately when the entrance is declined", () => {
    reduced = true;
    const start = vi.fn();
    startAfterHomeLoad(start);
    expect(start).toHaveBeenCalledOnce();
  });
});
