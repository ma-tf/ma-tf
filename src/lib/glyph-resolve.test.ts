// @vitest-environment happy-dom
import {
  finishScriptedEntrances,
  scriptedEntranceRunning,
  watchScriptedEntrances,
} from "@lib/client/entrance";
import { markGlyphs, randomGlyph, resolveGlyphs, startTitleResolve } from "@lib/glyph-resolve";
import {
  HOME_LOAD_MS,
  HOME_RESOLVE_MS,
  HOME_RESOLVE_START_MS,
  HOME_RESOLVE_STEP_MS,
} from "@lib/home-load";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const sfx = vi.hoisted(() => {
  const state = { held: 0, holds: 0, peak: 0, loopMs: 50 };
  return {
    state,
    loopMs: (_name: string) => state.loopMs,
    holdLoopSfx: (_name: string) => {
      state.held += 1;
      state.holds += 1;
      state.peak = Math.max(state.peak, state.held);
      return () => {
        state.held -= 1;
      };
    },
  };
});

vi.mock("@lib/loop-sfx", () => ({ holdLoopSfx: sfx.holdLoopSfx, loopMs: sfx.loopMs }));

function mockReduced(matches = false) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) => ({ matches, media: query }) as unknown as MediaQueryList,
  );
}

function letters(text: string) {
  const root = document.createElement("span");
  for (const letter of text) {
    const span = document.createElement("span");
    span.dataset.glyph = letter;
    span.textContent = letter;
    root.append(span);
  }
  document.body.append(root);
  return Array.from(root.children) as HTMLElement[];
}

function resolved(chars: HTMLElement[]) {
  return chars.filter((char) => char.dataset.resolved !== undefined);
}

function renderTitles(titles = ["Blog", "Projects"]) {
  let index = 0;
  document.body.innerHTML = titles
    .map((title) => {
      const glyphs = Array.from(title)
        .map((letter) => {
          const glyph = `<span data-glyph="${letter}" data-glyph-index="${index}">${letter}</span>`;
          index += 1;
          return glyph;
        })
        .join("");
      return `<span data-title><a href="/${title}">${glyphs}</a></span>`;
    })
    .join("");
  return Array.from(document.querySelectorAll<HTMLElement>("[data-glyph]"));
}

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = "";
  sfx.state.held = 0;
  sfx.state.holds = 0;
  sfx.state.peak = 0;
  sfx.state.loopMs = 50;
});

afterEach(() => {
  finishScriptedEntrances();
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete document.documentElement.dataset.motion;
  delete document.documentElement.dataset.flight;
});

describe("randomGlyph", () => {
  it("draws from the precursor alphabet", () => {
    expect(randomGlyph(() => 0)).toBe("A");
    expect(randomGlyph(() => 0.999)).toBe("z");
  });
});

describe("markGlyphs", () => {
  it("marks every visible character and skips spaces", () => {
    const chars = ["a", " ", "1"].map((text) => {
      const span = document.createElement("span");
      span.textContent = text;
      span.dataset.resolved = "";
      return span;
    });

    const marked = markGlyphs(chars, () => 0);

    expect(marked).toEqual([chars[0], chars[2]]);
    expect(chars[0]?.dataset.glyph).toBe("a");
    expect(chars[2]?.dataset.glyph).toBe("A");
    expect(chars[1]?.dataset.glyph).toBeUndefined();
    expect(resolved(marked)).toHaveLength(0);
  });
});

describe("resolveGlyphs", () => {
  it("settles one letter per step, left to right", () => {
    const chars = letters("Blog");
    resolveGlyphs(chars);

    vi.advanceTimersByTime(HOME_RESOLVE_MS - 1);
    expect(resolved(chars)).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(resolved(chars)).toEqual(chars.slice(0, 1));
    vi.advanceTimersByTime(HOME_RESOLVE_STEP_MS);
    expect(resolved(chars)).toEqual(chars.slice(0, 2));
    vi.advanceTimersByTime(HOME_RESOLVE_STEP_MS * 2);
    expect(resolved(chars)).toEqual(chars);
  });

  it("scrambles through random glyphs before settling", () => {
    const [char] = letters("B");
    if (!char) throw new Error("missing glyph");
    const draws = [0, 0.5, 0.999];
    resolveGlyphs([char], { random: () => draws.shift() ?? 0 });

    const seen: string[] = [];
    for (let elapsed = 0; elapsed < HOME_RESOLVE_MS; elapsed += HOME_RESOLVE_MS / 3) {
      vi.advanceTimersByTime(elapsed === 0 ? 0 : HOME_RESOLVE_MS / 3);
      seen.push(char.dataset.glyph ?? "");
      expect(char.dataset.resolved).toBeUndefined();
    }
    expect(seen).toEqual(["A", "a", "z"]);

    vi.advanceTimersByTime(HOME_RESOLVE_MS / 3);
    expect(char.dataset.resolved).toBe("");
    expect(char.textContent).toBe("B");
  });

  it("finishes at once and reports it once", () => {
    const chars = letters("Music");
    const onFinish = vi.fn();
    const handle = resolveGlyphs(chars, { startDelay: 1000, onFinish });

    handle.finish();
    handle.finish();

    expect(resolved(chars)).toEqual(chars);
    expect(onFinish).toHaveBeenCalledOnce();
  });

  it("cancels without settling or reporting", () => {
    const chars = letters("Music");
    const onFinish = vi.fn();
    const handle = resolveGlyphs(chars, { onFinish });

    vi.advanceTimersByTime(HOME_RESOLVE_MS);
    handle.cancel();
    vi.advanceTimersByTime(5000);

    expect(resolved(chars)).toEqual(chars.slice(0, 1));
    expect(onFinish).not.toHaveBeenCalled();
  });
});

describe("startTitleResolve", () => {
  it("starts after the flicker and ends with the load sequence", () => {
    mockReduced();
    const chars = renderTitles();
    const start = vi.fn();
    const end = vi.fn();
    const stopWatching = watchScriptedEntrances((started) => (started ? start() : end()));

    startTitleResolve();

    expect(start).toHaveBeenCalledOnce();
    expect(scriptedEntranceRunning()).toBe(true);
    vi.advanceTimersByTime(HOME_RESOLVE_START_MS + HOME_RESOLVE_MS - 1);
    expect(resolved(chars)).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(resolved(chars)).toEqual(chars.slice(0, 1));

    vi.advanceTimersByTime((chars.length - 1) * HOME_RESOLVE_STEP_MS);
    expect(resolved(chars)).toEqual(chars);
    expect(end).toHaveBeenCalledOnce();
    expect(scriptedEntranceRunning()).toBe(false);
    expect(HOME_RESOLVE_START_MS + (chars.length - 1) * HOME_RESOLVE_STEP_MS).toBeLessThan(
      HOME_LOAD_MS,
    );

    stopWatching();
  });

  it("resolves a hovered or focused title's letters at once", () => {
    mockReduced();
    const chars = renderTitles();
    startTitleResolve();
    const [blog, projects] = Array.from(document.querySelectorAll<HTMLElement>("[data-title]"));

    vi.advanceTimersByTime(HOME_RESOLVE_START_MS + HOME_RESOLVE_MS);
    projects?.dispatchEvent(new Event("pointerenter"));
    expect(resolved(chars)).toEqual([chars[0], ...chars.slice(4)]);

    blog?.dispatchEvent(new Event("focusin"));
    expect(resolved(chars)).toEqual(chars);
    expect(scriptedEntranceRunning()).toBe(false);
  });

  it("finishes the sweep when the motion control skips", () => {
    mockReduced();
    const chars = renderTitles();
    startTitleResolve();

    finishScriptedEntrances();

    expect(resolved(chars)).toEqual(chars);
    expect(scriptedEntranceRunning()).toBe(false);
  });

  it("finishes cleanly when a watcher skips as soon as it starts", () => {
    mockReduced();
    const chars = renderTitles();
    const stopWatching = watchScriptedEntrances((started) => {
      if (started) finishScriptedEntrances();
    });

    expect(() => startTitleResolve()).not.toThrow();

    expect(resolved(chars)).toEqual(chars);
    expect(scriptedEntranceRunning()).toBe(false);
    stopWatching();
  });

  it("counts its start from the flight's landing", async () => {
    mockReduced();
    const chars = renderTitles();
    document.documentElement.dataset.flight = "left";
    startTitleResolve();

    expect(scriptedEntranceRunning()).toBe(true);
    await vi.advanceTimersByTimeAsync(HOME_LOAD_MS);
    expect(resolved(chars)).toHaveLength(0);

    delete document.documentElement.dataset.flight;
    await vi.advanceTimersByTimeAsync(HOME_RESOLVE_START_MS + HOME_RESOLVE_MS - 1);
    expect(resolved(chars)).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(resolved(chars)).toEqual(chars.slice(0, 1));
  });

  it("finishes the sweep when the motion control skips during the flight", async () => {
    mockReduced();
    const chars = renderTitles();
    document.documentElement.dataset.flight = "left";
    startTitleResolve();

    finishScriptedEntrances();
    delete document.documentElement.dataset.flight;
    await vi.advanceTimersByTimeAsync(HOME_LOAD_MS);

    expect(resolved(chars)).toEqual(chars);
    expect(scriptedEntranceRunning()).toBe(false);
  });

  it("stops the sweep on cleanup", () => {
    mockReduced();
    const chars = renderTitles();
    const stop = startTitleResolve();

    stop();
    vi.advanceTimersByTime(HOME_LOAD_MS);

    expect(resolved(chars)).toHaveLength(0);
    expect(scriptedEntranceRunning()).toBe(false);
  });

  it("declines under reduced motion", () => {
    mockReduced(true);
    renderTitles();
    startTitleResolve();
    expect(scriptedEntranceRunning()).toBe(false);
  });

  it("declines on a revisit or skip", () => {
    mockReduced();
    renderTitles();
    for (const motion of ["revisit", "skipped"]) {
      document.documentElement.dataset.motion = motion;
      startTitleResolve();
      expect(scriptedEntranceRunning()).toBe(false);
    }
  });
});

describe("resolve sound", () => {
  it("holds the loop from the first scramble until one pass before the last letter settles", () => {
    const chars = letters("Blog");
    resolveGlyphs(chars, { startDelay: 100 });
    const end = 100 + 3 * HOME_RESOLVE_STEP_MS + HOME_RESOLVE_MS;

    vi.advanceTimersByTime(99);
    expect(sfx.state.held).toBe(0);
    vi.advanceTimersByTime(1);
    expect(sfx.state.held).toBe(1);

    vi.advanceTimersByTime(end - sfx.state.loopMs - 101);
    expect(sfx.state.held).toBe(1);
    vi.advanceTimersByTime(1);
    expect(sfx.state.held).toBe(0);
    expect(resolved(chars).length).toBeLessThan(chars.length);

    vi.advanceTimersByTime(sfx.state.loopMs);
    expect(resolved(chars)).toEqual(chars);
    expect(sfx.state.holds).toBe(1);
  });

  it("releases at the first scramble when the resolve is shorter than one pass", () => {
    sfx.state.loopMs = 1000;
    resolveGlyphs(letters("Blog"), { startDelay: 100 });

    vi.advanceTimersByTime(100);
    expect(sfx.state.holds).toBe(1);
    expect(sfx.state.held).toBe(0);

    vi.advanceTimersByTime(1000);
    expect(sfx.state.holds).toBe(1);
  });

  it("releases the loop on finish and cancel, and never holds it for a sweep not yet begun", () => {
    const finished = resolveGlyphs(letters("Music"));
    const cancelled = resolveGlyphs(letters("Music"));
    vi.advanceTimersByTime(0);
    expect(sfx.state.held).toBe(2);

    finished.finish();
    cancelled.cancel();
    expect(sfx.state.held).toBe(0);

    resolveGlyphs(letters("Blog"), { startDelay: 1000 }).finish();
    resolveGlyphs(letters("Blog"), { startDelay: 1000 }).cancel();
    vi.advanceTimersByTime(5000);
    expect(sfx.state.holds).toBe(2);
  });

  it("releases the loop and takes a fresh one at each title", () => {
    mockReduced();
    renderTitles();
    startTitleResolve();

    vi.advanceTimersByTime(HOME_RESOLVE_START_MS);
    expect(sfx.state.holds).toBe(1);
    vi.advanceTimersByTime(4 * HOME_RESOLVE_STEP_MS);
    expect(sfx.state.holds).toBe(2);
    expect(sfx.state.held).toBe(1);
    expect(sfx.state.peak).toBe(1);

    vi.advanceTimersByTime(HOME_LOAD_MS);
    expect(sfx.state.held).toBe(0);
  });

  it("takes no new title hold once the sweep is one pass from its end", () => {
    mockReduced();
    sfx.state.loopMs = 200;
    renderTitles(["Blog", "Projects", "Music"]);
    startTitleResolve();
    const end = HOME_RESOLVE_START_MS + 16 * HOME_RESOLVE_STEP_MS + HOME_RESOLVE_MS;

    vi.advanceTimersByTime(end - sfx.state.loopMs - 1);
    expect(sfx.state.holds).toBe(2);
    expect(sfx.state.held).toBe(1);
    vi.advanceTimersByTime(1);
    expect(sfx.state.held).toBe(0);

    vi.advanceTimersByTime(HOME_LOAD_MS);
    expect(sfx.state.holds).toBe(2);
  });

  it("keeps the title loop through a hovered title until the sweep ends", () => {
    mockReduced();
    const chars = renderTitles();
    startTitleResolve();
    const [, projects] = Array.from(document.querySelectorAll<HTMLElement>("[data-title]"));

    vi.advanceTimersByTime(HOME_RESOLVE_START_MS);
    expect(sfx.state.held).toBe(1);
    projects?.dispatchEvent(new Event("pointerenter"));
    expect(sfx.state.held).toBe(1);

    vi.advanceTimersByTime(HOME_RESOLVE_MS + 3 * HOME_RESOLVE_STEP_MS);
    expect(resolved(chars)).toEqual(chars);
    expect(sfx.state.held).toBe(0);
  });

  it("releases the title loop on a skip and on cleanup", () => {
    mockReduced();
    renderTitles();
    startTitleResolve();
    vi.advanceTimersByTime(HOME_RESOLVE_START_MS);
    expect(sfx.state.held).toBe(1);
    finishScriptedEntrances();
    expect(sfx.state.held).toBe(0);

    renderTitles();
    const stop = startTitleResolve();
    vi.advanceTimersByTime(HOME_RESOLVE_START_MS);
    expect(sfx.state.held).toBe(1);
    stop();
    vi.advanceTimersByTime(HOME_LOAD_MS);
    expect(sfx.state.held).toBe(0);
  });

  it("never holds the loop where the title sweep declines", () => {
    mockReduced(true);
    renderTitles();
    startTitleResolve();
    vi.advanceTimersByTime(HOME_LOAD_MS);
    expect(sfx.state.holds).toBe(0);
  });
});
