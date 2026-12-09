// @vitest-environment happy-dom
import {
  finishScriptedEntrances,
  scriptedEntranceRunning,
  watchScriptedEntrances,
} from "@lib/client/entrance";
import { startTypewriter, typeText } from "@lib/typewriter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const sfx = vi.hoisted(() => {
  const holds: { name: string; held: boolean }[] = [];
  return {
    holds,
    held: () => holds.filter((hold) => hold.held).length,
    holdLoopSfx: (name: string) => {
      const hold = { name, held: true };
      holds.push(hold);
      return () => {
        hold.held = false;
      };
    },
  };
});

vi.mock("@lib/loop-sfx", () => ({ holdLoopSfx: sfx.holdLoopSfx }));

const START_DELAY = 4100;

function typed() {
  return document.querySelectorAll(".typewriter-char-typed").length;
}

beforeEach(() => {
  sfx.holds.length = 0;
  vi.useFakeTimers();
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) => ({ matches: false, media: query }) as unknown as MediaQueryList,
  );
  document.body.innerHTML = `<p data-typewriter data-typewriter-delay="${START_DELAY}">Hi</p>`;
});

afterEach(() => {
  finishScriptedEntrances();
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

    expect(scriptedEntranceRunning()).toBe(true);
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

    finishScriptedEntrances();
    delete document.documentElement.dataset.flight;
    await vi.advanceTimersByTimeAsync(START_DELAY);

    expect(typed()).toBe(2);
    expect(scriptedEntranceRunning()).toBe(false);
  });

  it("shows a caret unless the target turns it off", () => {
    startTypewriter();
    vi.advanceTimersByTime(START_DELAY);
    expect(document.querySelectorAll(".typewriter-caret")).toHaveLength(1);

    finishScriptedEntrances();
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
    expect(scriptedEntranceRunning()).toBe(false);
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
    finishScriptedEntrances();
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
    const stopWatching = watchScriptedEntrances((started) => {
      if (!started) ended();
    });
    startTypewriter();
    vi.advanceTimersByTime(100);

    finishScriptedEntrances();
    vi.advanceTimersByTime(1000);

    expect(typed()).toBe(5);
    expect(scriptedEntranceRunning()).toBe(false);
    expect(ended).toHaveBeenCalledTimes(1);
    stopWatching();
  });

  it("finishes cleanly when a watcher skips as soon as it starts", () => {
    const stopWatching = watchScriptedEntrances((started) => {
      if (started) finishScriptedEntrances();
    });

    expect(() => startTypewriter()).not.toThrow();

    expect(typed()).toBe(5);
    expect(scriptedEntranceRunning()).toBe(false);
    stopWatching();
  });

  it("declines on a revisit and leaves the text visible", () => {
    document.documentElement.dataset.motion = "revisit";
    startTypewriter();
    vi.advanceTimersByTime(1000);
    expect(scriptedEntranceRunning()).toBe(false);
    expect(typed()).toBe(0);
    expect(document.querySelector(".typewriter-active")).toBeNull();
  });

  it("declines under reduced motion and leaves the text visible", () => {
    vi.mocked(window.matchMedia).mockImplementation(
      (query) => ({ matches: true, media: query }) as unknown as MediaQueryList,
    );
    startTypewriter();
    expect(scriptedEntranceRunning()).toBe(false);
    expect(document.querySelector(".typewriter-active")).toBeNull();
  });

  it("stops typing when cleaned up", () => {
    const stop = startTypewriter();
    vi.advanceTimersByTime(100);
    stop();
    vi.advanceTimersByTime(1000);
    expect(typed()).toBe(1);
    expect(scriptedEntranceRunning()).toBe(false);
  });
});

describe("typing sound", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <p id="a" data-typewriter data-typewriter-delay="100" data-typewriter-caret="off">ab</p>
      <p id="b" data-typewriter data-typewriter-caret="off">cd</p>
    `;
  });

  it("loops from the first typed character until the target finishes", () => {
    startTypewriter();

    vi.advanceTimersByTime(99);
    expect(sfx.holds).toEqual([]);

    vi.advanceTimersByTime(1);
    expect(sfx.holds).toEqual([{ name: "typewriter", held: true }]);

    vi.advanceTimersByTime(1000);
    expect(sfx.holds).toHaveLength(2);
    expect(sfx.held()).toBe(0);
  });

  it("releases each target's loop before the next takes a fresh one", () => {
    const peak: number[] = [];
    startTypewriter();

    for (let elapsed = 0; elapsed < 200; elapsed += 1) {
      vi.advanceTimersByTime(1);
      peak.push(sfx.held());
    }

    expect(Math.max(...peak)).toBe(1);
    expect(sfx.holds.map((hold) => hold.name)).toEqual(["typewriter", "typewriter"]);
  });

  it("releases the loop when skipped", () => {
    startTypewriter();
    vi.advanceTimersByTime(100);
    expect(sfx.held()).toBe(1);

    finishScriptedEntrances();

    expect(sfx.held()).toBe(0);
    vi.advanceTimersByTime(1000);
    expect(sfx.holds).toHaveLength(1);
  });

  it("releases the loop when cleaned up", () => {
    const stop = startTypewriter();
    vi.advanceTimersByTime(100);

    stop();

    expect(sfx.held()).toBe(0);
  });

  it("releases the loop when typing is cancelled", () => {
    const element = document.getElementById("b") as HTMLElement;
    const typing = typeText(element, { caret: false });
    vi.advanceTimersByTime(1);
    expect(sfx.held()).toBe(1);

    typing.cancel();

    expect(sfx.held()).toBe(0);
  });

  it("stays silent where the entrance is declined", () => {
    document.documentElement.dataset.motion = "revisit";
    startTypewriter();
    typeText(document.getElementById("b") as HTMLElement, { caret: false });
    vi.advanceTimersByTime(1000);

    expect(document.querySelectorAll("#b .typewriter-char-typed")).toHaveLength(2);
    expect(sfx.holds).toEqual([]);
  });

  it("sounds on a revisit when the caller asks for sound", () => {
    document.documentElement.dataset.motion = "revisit";
    const typing = typeText(document.getElementById("b") as HTMLElement, {
      caret: false,
      sound: true,
    });
    vi.advanceTimersByTime(1000);

    expect(sfx.holds.map((hold) => hold.name)).toEqual(["typewriter"]);
    typing.cancel();
  });

  it("stays silent under reduced motion even when the caller asks for sound", () => {
    vi.mocked(window.matchMedia).mockImplementation(
      (query) => ({ matches: true, media: query }) as unknown as MediaQueryList,
    );
    typeText(document.getElementById("b") as HTMLElement, { caret: false, sound: true });
    vi.advanceTimersByTime(1000);

    expect(document.querySelectorAll("#b .typewriter-char-typed")).toHaveLength(2);
    expect(sfx.holds).toEqual([]);
  });

  it("stays silent under reduced motion", () => {
    vi.mocked(window.matchMedia).mockImplementation(
      (query) => ({ matches: true, media: query }) as unknown as MediaQueryList,
    );
    startTypewriter();
    vi.advanceTimersByTime(1000);

    expect(sfx.holds).toEqual([]);
  });
});
