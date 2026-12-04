// @vitest-environment happy-dom
import { finishTypewriter, isTypewriterRunning, startTypewriter } from "@lib/typewriter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const START_DELAY = 4100;

function typed() {
  return document.querySelectorAll(".typewriter-char-typed").length;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) => ({ matches: false, media: query }) as unknown as MediaQueryList,
  );
  document.body.innerHTML = "<p data-typewriter>Hi</p>";
});

afterEach(() => {
  finishTypewriter();
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete document.documentElement.dataset.flight;
  delete document.documentElement.dataset.motion;
});

describe("startTypewriter", () => {
  it("types after its start delay", () => {
    startTypewriter();

    vi.advanceTimersByTime(START_DELAY - 1);
    expect(typed()).toBe(0);
    vi.advanceTimersByTime(1);
    expect(typed()).toBe(1);
  });

  it("counts its start delay from the flight's landing", async () => {
    document.documentElement.dataset.flight = "right";
    startTypewriter();

    expect(isTypewriterRunning()).toBe(true);
    await vi.advanceTimersByTimeAsync(START_DELAY);
    expect(typed()).toBe(0);

    delete document.documentElement.dataset.flight;
    await vi.advanceTimersByTimeAsync(START_DELAY - 1);
    expect(typed()).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(typed()).toBe(1);
  });

  it("finishes at once when the motion control skips during the flight", async () => {
    document.documentElement.dataset.flight = "right";
    startTypewriter();

    finishTypewriter();
    delete document.documentElement.dataset.flight;
    await vi.advanceTimersByTimeAsync(START_DELAY);

    expect(typed()).toBe(2);
    expect(isTypewriterRunning()).toBe(false);
  });

  it("declines on a revisit", () => {
    document.documentElement.dataset.motion = "revisit";
    startTypewriter();
    expect(isTypewriterRunning()).toBe(false);
  });
});
