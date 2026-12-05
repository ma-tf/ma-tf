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
  document.body.innerHTML = `<p data-typewriter data-typewriter-delay="${START_DELAY}">Hi</p>`;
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

  it("shows a caret unless the target turns it off", () => {
    startTypewriter();
    vi.advanceTimersByTime(START_DELAY);
    expect(document.querySelectorAll(".typewriter-caret")).toHaveLength(1);

    finishTypewriter();
    document.body.innerHTML = '<p data-typewriter data-typewriter-caret="off">Hi</p>';
    startTypewriter();
    vi.advanceTimersByTime(1);
    expect(document.querySelectorAll(".typewriter-caret")).toHaveLength(0);
  });
});

describe("startTypewriter with several targets", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <p id="a" data-typewriter data-typewriter-delay="100" data-typewriter-caret="off">ab</p>
      <p id="b" data-typewriter data-typewriter-delay="900" data-typewriter-caret="off">cd</p>
      <span id="x" data-typewriter data-typewriter-caret="off">x</span>
    `;
  });

  function typedIn(id: string) {
    return document.querySelectorAll(`#${id} .typewriter-char-typed`).length;
  }

  it("hides every target before the first starts", () => {
    startTypewriter();
    for (const id of ["a", "b", "x"]) {
      expect(document.getElementById(id)?.classList.contains("typewriter-active")).toBe(true);
      expect(typedIn(id)).toBe(0);
    }
  });

  it("types one target after another, in document order", () => {
    const seen: number[][] = [];
    startTypewriter();

    for (let elapsed = 0; elapsed < 200; elapsed += 1) {
      vi.advanceTimersByTime(1);
      const state = [typedIn("a"), typedIn("b"), typedIn("x")];
      if (seen.at(-1)?.join() !== state.join()) seen.push(state);
    }

    expect(seen).toEqual([
      [0, 0, 0],
      [1, 0, 0],
      [2, 0, 0],
      [2, 1, 0],
      [2, 2, 0],
      [2, 2, 1],
    ]);
    expect(isTypewriterRunning()).toBe(false);
  });

  it("marks each target done as it finishes typing", () => {
    const done = () =>
      ["a", "b", "x"].map((id) =>
        document.getElementById(id)?.hasAttribute("data-typewriter-done"),
      );
    startTypewriter();

    vi.advanceTimersByTime(106);
    expect(done()).toEqual([false, false, false]);
    vi.advanceTimersByTime(6);
    expect(done()).toEqual([true, false, false]);
    vi.advanceTimersByTime(100);
    expect(done()).toEqual([true, true, true]);
  });

  it("marks every target done when skipped", () => {
    startTypewriter();
    vi.advanceTimersByTime(100);
    finishTypewriter();
    expect(document.querySelectorAll("[data-typewriter-done]")).toHaveLength(3);
  });

  it("counts the first target's delay only", () => {
    startTypewriter();
    vi.advanceTimersByTime(99);
    expect(typed()).toBe(0);
    vi.advanceTimersByTime(1);
    expect(typed()).toBe(1);
  });

  it("finishes every target when skipped mid-sequence", () => {
    const ended = vi.fn();
    window.addEventListener("typewriter:end", ended);
    startTypewriter();
    vi.advanceTimersByTime(100);

    finishTypewriter();
    vi.advanceTimersByTime(1000);

    expect(typed()).toBe(5);
    expect(isTypewriterRunning()).toBe(false);
    expect(ended).toHaveBeenCalledTimes(1);
    window.removeEventListener("typewriter:end", ended);
  });

  it("declines under reduced motion and leaves the text visible", () => {
    vi.mocked(window.matchMedia).mockImplementation(
      (query) => ({ matches: true, media: query }) as unknown as MediaQueryList,
    );
    startTypewriter();
    expect(isTypewriterRunning()).toBe(false);
    expect(document.querySelector(".typewriter-active")).toBeNull();
  });

  it("stops typing when cleaned up", () => {
    const stop = startTypewriter();
    vi.advanceTimersByTime(100);
    stop();
    vi.advanceTimersByTime(1000);
    expect(typed()).toBe(1);
    expect(isTypewriterRunning()).toBe(false);
  });
});
