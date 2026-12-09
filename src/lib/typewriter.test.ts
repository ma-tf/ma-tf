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
    holdLoop: (name: string) => {
      const hold = { name, held: true };
      holds.push(hold);
      return () => {
        hold.held = false;
      };
    },
  };
});

vi.mock("@lib/sfx", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@lib/sfx")>()),
  holdLoop: sfx.holdLoop,
}));

const START_DELAY = 4100;

async function settled() {
  for (let turn = 0; turn < 6; turn += 1) await Promise.resolve();
}

async function startTyping() {
  const stop = startTypewriter();
  await settled();
  return stop;
}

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
});

describe("startTypewriter", () => {
  it("types after its start delay", async () => {
    await startTyping();

    vi.advanceTimersByTime(START_DELAY - 1);
    expect(typed()).toBe(0);
    vi.advanceTimersByTime(1);
    expect(typed()).toBe(1);
  });

  it("shows a caret unless the target turns it off", async () => {
    await startTyping();
    vi.advanceTimersByTime(START_DELAY);
    expect(document.querySelectorAll(".typewriter-caret")).toHaveLength(1);

    finishScriptedEntrances();
    document.body.innerHTML = '<p data-typewriter data-typewriter-caret="off">Hi</p>';
    await startTyping();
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

  it("hides every target before the first starts", async () => {
    await startTyping();
    for (const id of ["a", "b", "x"]) {
      expect(document.getElementById(id)?.classList.contains("typewriter-active")).toBe(true);
      expect(typedIn(id)).toBe(0);
    }
  });

  it("types one target after another, in document order", async () => {
    const seen: number[][] = [];
    await startTyping();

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
    await settled();
    expect(scriptedEntranceRunning()).toBe(false);
  });

  it("marks each target done as it finishes typing", async () => {
    const done = () =>
      ["a", "b", "x"].map((id) =>
        document.getElementById(id)?.hasAttribute("data-typewriter-done"),
      );
    await startTyping();

    vi.advanceTimersByTime(106);
    expect(done()).toEqual([false, false, false]);
    vi.advanceTimersByTime(6);
    expect(done()).toEqual([true, false, false]);
    vi.advanceTimersByTime(100);
    expect(done()).toEqual([true, true, true]);
  });

  it("marks every target done when skipped", async () => {
    await startTyping();
    vi.advanceTimersByTime(100);
    finishScriptedEntrances();
    expect(document.querySelectorAll("[data-typewriter-done]")).toHaveLength(3);
  });

  it("counts the first target's delay only", async () => {
    await startTyping();
    vi.advanceTimersByTime(99);
    expect(typed()).toBe(0);
    vi.advanceTimersByTime(1);
    expect(typed()).toBe(1);
  });

  it("finishes every target when skipped mid-sequence", async () => {
    const ended = vi.fn();
    const stopWatching = watchScriptedEntrances((started) => {
      if (!started) ended();
    });
    await startTyping();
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

  it("stops typing when cleaned up", async () => {
    const stop = await startTyping();
    vi.advanceTimersByTime(100);
    stop();
    vi.advanceTimersByTime(1000);
    expect(typed()).toBe(1);
    expect(scriptedEntranceRunning()).toBe(false);
  });
});

describe("startTypewriter with descriptions settled off screen", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <article data-fold="above">
        <p id="a" data-typewriter data-typewriter-delay="100" data-typewriter-caret="off">ab</p>
      </article>
      <article data-fold="settled">
        <p id="b" data-typewriter data-typewriter-delay="100" data-typewriter-caret="off">cd</p>
      </article>
    `;
  });

  const target = (id: string) => document.getElementById(id);

  it("shows a settled description whole without typing it", async () => {
    await startTyping();

    expect(target("b")?.textContent).toBe("cd");
    expect(target("b")?.querySelectorAll(".typewriter-char-typed")).toHaveLength(2);
    expect(target("b")?.hasAttribute("data-typewriter-done")).toBe(true);
    expect(target("a")?.querySelectorAll(".typewriter-char-typed")).toHaveLength(0);
  });

  it("types the description in view and ends without waiting on the settled one", async () => {
    await startTyping();

    vi.advanceTimersByTime(100);
    expect(target("a")?.querySelectorAll(".typewriter-char-typed")).toHaveLength(1);
    vi.advanceTimersByTime(12);
    expect(target("a")?.hasAttribute("data-typewriter-done")).toBe(true);
    await settled();
    expect(scriptedEntranceRunning()).toBe(false);
  });

  it("gives the first description in view the start delay", async () => {
    document.querySelector("article")?.setAttribute("data-fold", "settled");
    document.querySelectorAll("article")[1]?.setAttribute("data-fold", "above");
    await startTyping();

    vi.advanceTimersByTime(99);
    expect(target("b")?.querySelectorAll(".typewriter-char-typed")).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(target("b")?.querySelectorAll(".typewriter-char-typed")).toHaveLength(1);
  });

  it("counts the wait for the fonts against the start delay", async () => {
    const fonts: { loaded?: () => void } = {};
    const ready = new Promise<void>((resolve) => {
      fonts.loaded = resolve;
    });
    Object.defineProperty(document, "fonts", { value: { ready }, configurable: true });
    startTypewriter();

    vi.advanceTimersByTime(60);
    fonts.loaded?.();
    await settled();
    vi.advanceTimersByTime(39);
    expect(target("a")?.querySelectorAll(".typewriter-char-typed")).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(target("a")?.querySelectorAll(".typewriter-char-typed")).toHaveLength(1);
    Reflect.deleteProperty(document, "fonts");
  });
});

describe("typing sound", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <p id="a" data-typewriter data-typewriter-delay="100" data-typewriter-caret="off">ab</p>
      <p id="b" data-typewriter data-typewriter-caret="off">cd</p>
    `;
  });

  it("loops from the first typed character until the target finishes", async () => {
    await startTyping();

    vi.advanceTimersByTime(99);
    expect(sfx.holds).toEqual([]);

    vi.advanceTimersByTime(1);
    expect(sfx.holds).toEqual([{ name: "typewriter", held: true }]);

    vi.advanceTimersByTime(1000);
    expect(sfx.holds).toHaveLength(2);
    expect(sfx.held()).toBe(0);
  });

  it("releases each target's loop before the next takes a fresh one", async () => {
    const peak: number[] = [];
    await startTyping();

    for (let elapsed = 0; elapsed < 200; elapsed += 1) {
      vi.advanceTimersByTime(1);
      peak.push(sfx.held());
    }

    expect(Math.max(...peak)).toBe(1);
    expect(sfx.holds.map((hold) => hold.name)).toEqual(["typewriter", "typewriter"]);
  });

  it("releases the loop when skipped", async () => {
    await startTyping();
    vi.advanceTimersByTime(100);
    expect(sfx.held()).toBe(1);

    finishScriptedEntrances();

    expect(sfx.held()).toBe(0);
    vi.advanceTimersByTime(1000);
    expect(sfx.holds).toHaveLength(1);
  });

  it("releases the loop when cleaned up", async () => {
    const stop = await startTyping();
    vi.advanceTimersByTime(100);

    stop();

    expect(sfx.held()).toBe(0);
  });

  it("releases the loop when typing is cancelled", () => {
    const element = document.getElementById("b") as HTMLElement;
    const typing = typeText(element, { caret: false, sound: true });
    vi.advanceTimersByTime(1);
    expect(sfx.held()).toBe(1);

    typing.cancel();

    expect(sfx.held()).toBe(0);
  });

  it("sounds only when the caller asks for sound", () => {
    typeText(document.getElementById("a") as HTMLElement, { caret: false });
    const typing = typeText(document.getElementById("b") as HTMLElement, {
      caret: false,
      sound: true,
    });
    vi.advanceTimersByTime(1000);

    expect(document.querySelectorAll(".typewriter-char-typed")).toHaveLength(4);
    expect(sfx.holds.map((hold) => hold.name)).toEqual(["typewriter"]);
    typing.cancel();
  });
});
