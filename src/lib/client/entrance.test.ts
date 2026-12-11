// @vitest-environment happy-dom
import {
  ENTRANCE_KEYFRAMES,
  ENTRANCE_SELECTOR,
  finishScriptedEntrances,
  gateEntrance,
  pageHasEntrance,
  scriptedEntranceRunning,
  startEntrancePhase,
  startScriptedEntrance,
  watchScriptedEntrances,
  type EntrancePhase,
} from "@lib/client/entrance";
import { navigate } from "astro:transitions/client";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("astro:transitions/client", () => ({ navigate: vi.fn() }));

const html = () => document.documentElement;

function mockReduced(matches: boolean) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) => ({ matches, media: query }) as unknown as MediaQueryList,
  );
}

beforeEach(() => {
  document.body.innerHTML = "";
  mockReduced(false);
});

afterEach(() => {
  finishScriptedEntrances();
  vi.restoreAllMocks();
  delete html().dataset.motion;
  delete html().dataset.flight;
  delete html().dataset.greeting;
});

describe("pageHasEntrance", () => {
  const page = (markup: string) => {
    document.body.innerHTML = markup;
    return pageHasEntrance();
  };

  it("finds the entrance utilities, responsive prefixes included", () => {
    expect(page('<div class="animate-fade-up-200"></div>')).toBe(true);
    expect(page('<div class="md:animate-fade-in"></div>')).toBe(true);
  });

  it("counts a typewriter as an entrance", () => {
    expect(page("<p data-typewriter>Hi</p>")).toBe(true);
  });

  it("ignores the scroll-driven fade and pages with no entrance", () => {
    expect(page('<div class="animate-fade-in-scroll"></div>')).toBe(false);
    expect(page("<p>Still</p>")).toBe(false);
  });
});

describe("gateEntrance", () => {
  type When = "now" | "landing" | "never";
  type Visit = { flying: boolean; reduced?: boolean; motion?: string; skip?: boolean };

  const mutations = () => new Promise((resolve) => setTimeout(resolve, 0));

  const visits: Record<string, Visit> = {
    "already landed": { flying: false },
    "in flight then landed": { flying: true },
    reduced: { flying: true, reduced: true },
    revisit: { flying: true, motion: "revisit" },
    skipped: { flying: true, motion: "skipped" },
    "skipped during flight": { flying: true, skip: true },
  };

  const runners: Record<string, (start: () => void) => void> = {
    drop: (start) => gateEntrance(start, { declined: "drop" }),
    start: (start) => gateEntrance(start, { declined: "start" }),
    hold: (start) => gateEntrance(start, { declined: "hold" }),
    scripted: (start) =>
      startScriptedEntrance(() => ({
        play: () => {
          start();
          return new Promise(() => {});
        },
        finish: () => {},
        cancel: () => {},
      })),
  };

  it.each<[string, When, When, When, When]>([
    ["already landed", "now", "now", "now", "now"],
    ["in flight then landed", "landing", "landing", "landing", "landing"],
    ["reduced", "never", "now", "landing", "never"],
    ["revisit", "never", "now", "landing", "never"],
    ["skipped", "never", "now", "landing", "never"],
    ["skipped during flight", "never", "landing", "landing", "never"],
  ])("%s: drop %s, start %s, hold %s, scripted %s", async (visit, ...expected) => {
    const seen: (When | "early")[] = [];
    for (const runner of Object.keys(runners)) {
      finishScriptedEntrances();
      delete html().dataset.motion;
      delete html().dataset.flight;
      vi.restoreAllMocks();
      const { flying, reduced = false, motion, skip = false } = visits[visit] as Visit;
      mockReduced(reduced);
      if (motion) html().dataset.motion = motion;
      if (flying) html().dataset.flight = "right";
      const start = vi.fn();
      const ran = () => start.mock.calls.length > 0;

      runners[runner]?.(start);
      if (ran()) {
        seen.push("now");
        continue;
      }
      if (skip) {
        html().dataset.motion = "skipped";
        finishScriptedEntrances();
      }
      html().dataset.flight = "back";
      await mutations();
      if (ran()) {
        seen.push("early");
        continue;
      }
      delete html().dataset.flight;
      await mutations();
      seen.push(ran() ? "landing" : "never");
    }
    expect(seen).toEqual(expected);
  });

  it("holds a first visit's entrance behind the greeting and a flight alike", async () => {
    html().dataset.greeting = "";
    html().dataset.flight = "left";
    const start = vi.fn();

    gateEntrance(start, { declined: "drop" });
    delete html().dataset.flight;
    await mutations();
    expect(start).not.toHaveBeenCalled();

    delete html().dataset.greeting;
    await mutations();
    expect(start).toHaveBeenCalledOnce();
  });

  it("counts a delay from the landing, and skips it when a decline starts at once", async () => {
    vi.useFakeTimers();
    html().dataset.flight = "left";
    const start = vi.fn();

    gateEntrance(start, { declined: "start", delay: 1000 });
    await vi.advanceTimersByTimeAsync(1000);
    expect(start).not.toHaveBeenCalled();

    delete html().dataset.flight;
    await vi.advanceTimersByTimeAsync(999);
    expect(start).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(start).toHaveBeenCalledOnce();

    html().dataset.motion = "revisit";
    const declined = vi.fn();
    gateEntrance(declined, { declined: "start", delay: 1000 });
    expect(declined).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it("tells a dropping caller when it drops, at once or on landing", async () => {
    html().dataset.motion = "revisit";
    const start = vi.fn();
    const dropped = vi.fn();
    gateEntrance(start, { declined: "drop", dropped });
    expect(dropped).toHaveBeenCalledOnce();

    delete html().dataset.motion;
    html().dataset.flight = "left";
    gateEntrance(start, { declined: "drop", dropped });
    html().dataset.motion = "skipped";
    delete html().dataset.flight;
    await mutations();

    expect(dropped).toHaveBeenCalledTimes(2);
    expect(start).not.toHaveBeenCalled();
  });

  it("cancels a held start and forwards the cleanup of one that ran", async () => {
    html().dataset.flight = "pan";
    const held = vi.fn();
    gateEntrance(held, { declined: "hold" })();
    delete html().dataset.flight;
    await mutations();
    expect(held).not.toHaveBeenCalled();

    const stop = vi.fn();
    gateEntrance(() => stop, { declined: "hold" })();
    expect(stop).toHaveBeenCalledOnce();
  });
});

describe("scripted entrances", () => {
  function deferred() {
    const settle = { resolve: () => {} };
    const promise = new Promise<void>((resolve) => {
      settle.resolve = resolve;
    });
    return { promise, resolve: () => settle.resolve() };
  }

  function scripted(play: () => Promise<unknown> = () => new Promise(() => {})) {
    const run = { play: vi.fn(play), finish: vi.fn(), cancel: vi.fn() };
    const stop = startScriptedEntrance(() => run);
    return { run, stop };
  }

  function watch() {
    const seen: boolean[] = [];
    const stop = watchScriptedEntrances((started) => seen.push(started));
    return { seen, stop };
  }

  it("runs from its registration until its play settles, telling every watcher", async () => {
    const watcher = watch();
    const playing = deferred();
    scripted(() => playing.promise);

    expect(scriptedEntranceRunning()).toBe(true);
    playing.resolve();
    await Promise.resolve();

    expect(scriptedEntranceRunning()).toBe(false);
    expect(watcher.seen).toEqual([true, false]);
    watcher.stop();
  });

  it("ends itself when the play fails or throws", async () => {
    const watcher = watch();
    scripted(() => Promise.reject(new Error("broken")));
    await Promise.resolve();
    expect(scriptedEntranceRunning()).toBe(false);

    expect(() =>
      scripted(() => {
        throw new Error("broken");
      }),
    ).toThrow("broken");
    expect(scriptedEntranceRunning()).toBe(false);
    expect(watcher.seen).toEqual([true, false, true, false]);
    watcher.stop();
  });

  it("finishes every running entrance at once on a skip, before or during its play", () => {
    html().dataset.flight = "left";
    const held = scripted();
    delete html().dataset.flight;
    const playing = scripted();

    finishScriptedEntrances();

    expect(held.run.play).not.toHaveBeenCalled();
    expect(playing.run.play).toHaveBeenCalledOnce();
    expect(held.run.finish).toHaveBeenCalledOnce();
    expect(playing.run.finish).toHaveBeenCalledOnce();
    expect(scriptedEntranceRunning()).toBe(false);
  });

  it("never plays an entrance skipped during the flight", async () => {
    html().dataset.flight = "left";
    const { run } = scripted();

    finishScriptedEntrances();
    delete html().dataset.flight;
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(run.play).not.toHaveBeenCalled();
  });

  it("stays running while another entrance has not ended", async () => {
    const playing = deferred();
    scripted(() => playing.promise);
    scripted();

    playing.resolve();
    await Promise.resolve();

    expect(scriptedEntranceRunning()).toBe(true);
  });

  it("finishes cleanly when a watcher skips as soon as it starts", () => {
    const stopWatching = watchScriptedEntrances((started) => {
      if (started) finishScriptedEntrances();
    });

    const { run } = scripted();

    expect(run.finish).toHaveBeenCalledOnce();
    expect(run.play).not.toHaveBeenCalled();
    expect(scriptedEntranceRunning()).toBe(false);
    stopWatching();
  });

  it("cancels on teardown, silently and without finishing", () => {
    const { run, stop } = scripted();
    const watcher = watch();

    stop();
    finishScriptedEntrances();

    expect(run.cancel).toHaveBeenCalledOnce();
    expect(run.finish).not.toHaveBeenCalled();
    expect(scriptedEntranceRunning()).toBe(false);
    expect(watcher.seen).toEqual([]);
    watcher.stop();
  });

  it("ends without playing when the entrance ends itself before landing", async () => {
    html().dataset.flight = "left";
    const watcher = watch();
    let end: (() => void) | undefined;
    const run = { play: vi.fn(() => new Promise(() => {})), finish: vi.fn(), cancel: vi.fn() };
    startScriptedEntrance((ended) => {
      end = ended;
      return run;
    });

    end?.();
    delete html().dataset.flight;
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(run.play).not.toHaveBeenCalled();
    expect(scriptedEntranceRunning()).toBe(false);
    expect(watcher.seen).toEqual([true, false]);
    watcher.stop();
  });

  it("registers nothing when there is nothing to play", () => {
    startScriptedEntrance(() => undefined);

    expect(scriptedEntranceRunning()).toBe(false);
  });

  it("never prepares a declined entrance, so its content stays as rendered", () => {
    html().dataset.motion = "revisit";
    const prepare = vi.fn(() => undefined);

    startScriptedEntrance(prepare);

    expect(prepare).not.toHaveBeenCalled();
  });
});

describe("startEntrancePhase", () => {
  type Running = Animation & { end: () => void };

  const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

  function animation(playState: AnimationPlayState = "running", endTime?: number): Running {
    const settle = { end: () => {} };
    const finished = new Promise<void>((resolve) => {
      settle.end = resolve;
    });
    if (playState === "finished") settle.end();
    const effect = endTime === undefined ? null : { getComputedTiming: () => ({ endTime }) };
    return {
      animationName: "fadeUpFade",
      playState,
      finished,
      effect,
      currentTime: 0,
      playbackRate: 1,
      end: () => settle.end(),
    } as never;
  }

  function scripted() {
    const ends: (() => void)[] = [];
    startScriptedEntrance((end) => {
      ends.push(end);
      return { play: () => new Promise(() => {}), finish: () => {}, cancel: () => {} };
    });
    return () => {
      for (const end of ends) end();
    };
  }

  function entrance(...animations: Animation[]) {
    const element = document.createElement("div");
    element.className = "animate-fade-up";
    element.getAnimations = () => animations;
    document.body.append(element);
    return element;
  }

  function phases() {
    const seen: EntrancePhase[] = [];
    const control = startEntrancePhase((phase) => seen.push(phase));
    return { seen, control };
  }

  afterEach(() => {
    vi.useRealTimers();
    vi.mocked(navigate).mockClear();
    sessionStorage.clear();
  });

  it.each<[string, () => void, EntrancePhase]>([
    ["reduced motion", () => mockReduced(true), "declined"],
    ["no entrance", () => (document.body.innerHTML = ""), "none"],
    ["a revisit", () => (html().dataset.motion = "revisit"), "revisit"],
    ["a skip already taken", () => (html().dataset.motion = "skipped"), "skipped"],
  ])("settles at once on %s", (_, arrange, expected) => {
    entrance(animation());
    arrange();
    expect(phases().seen).toEqual([expected]);
  });

  it("finishes a frame after starting when the entrances already have", async () => {
    entrance(animation("finished"));
    const { seen } = phases();
    expect(seen).toEqual([]);
    await frame();
    expect(seen).toEqual(["finished"]);
  });

  it("ignores animations that are not entrances", async () => {
    entrance(Object.assign(animation(), { animationName: "caret-blink" }));
    const { seen } = phases();
    await frame();
    expect(seen).toEqual(["finished"]);
  });

  it("runs until the last entrance finishes", async () => {
    const first = animation();
    const second = animation();
    entrance(first, second);
    const { seen } = phases();

    first.end();
    await flush();
    expect(seen).toEqual(["running"]);
    second.end();
    await flush();
    await frame();
    expect(seen).toEqual(["running", "finished"]);
  });

  it("waits for the flight, then runs once it lands", async () => {
    html().dataset.flight = "left";
    const fade = animation();
    entrance(fade);
    const { seen } = phases();

    delete html().dataset.flight;
    await flush();
    fade.end();
    await flush();
    await frame();

    expect(seen).toEqual(["waiting", "running", "finished"]);
  });

  it("skips while waiting, marking the page skipped and finishing scripted entrances", async () => {
    html().dataset.flight = "left";
    entrance(animation());
    const run = { play: vi.fn(() => new Promise(() => {})), finish: vi.fn(), cancel: vi.fn() };
    startScriptedEntrance(() => run);
    const { seen, control } = phases();

    control.skip();
    delete html().dataset.flight;
    await flush();

    expect(seen).toEqual(["waiting", "skipped"]);
    expect(html().dataset.motion).toBe("skipped");
    expect(run.finish).toHaveBeenCalledOnce();
    expect(run.play).not.toHaveBeenCalled();
  });

  it("keeps running through an entrance that starts as another ends", async () => {
    const first = animation();
    const late = animation();
    const lateElement = entrance();
    entrance(first);
    const { seen } = phases();

    lateElement.getAnimations = () => [late];
    first.end();
    await flush();
    expect(seen).toEqual(["running"]);

    late.end();
    await flush();
    await frame();
    expect(seen).toEqual(["running", "finished"]);
  });

  it("stays finished when an entrance starts later, such as dates re-mounting", async () => {
    const element = entrance(animation("finished"));
    const { seen } = phases();
    await frame();

    const late = animation();
    element.getAnimations = () => [late];
    element.dispatchEvent(new Event("animationstart", { bubbles: true }));
    late.end();
    await flush();
    await frame();

    expect(seen).toEqual(["finished"]);
  });

  it("runs while a scripted entrance is registered", async () => {
    entrance();
    const { seen } = phases();
    const end = scripted();
    expect(seen).toEqual(["running"]);

    end();
    expect(seen).toEqual(["running"]);
    await frame();
    expect(seen).toEqual(["running", "finished"]);
  });

  it("keeps running when an entrance appears just after the last scripted one ends", async () => {
    const element = entrance();
    const { seen } = phases();
    const end = scripted();

    end();
    const chips = animation();
    element.getAnimations = () => [chips];
    await frame();
    expect(seen).toEqual(["running"]);

    chips.end();
    await flush();
    await frame();
    expect(seen).toEqual(["running", "finished"]);
  });

  it("never forces the finish while a scripted entrance is registered", async () => {
    vi.useFakeTimers();
    entrance(animation("running", 600));
    const { seen } = phases();
    const end = scripted();

    await vi.advanceTimersByTimeAsync(30_000);
    expect(seen).toEqual(["running"]);
    expect(scriptedEntranceRunning()).toBe(true);

    end();
    await vi.advanceTimersByTimeAsync(1600);
    expect(seen).toEqual(["running", "finished"]);
  });

  it("forces the finish only after a long-delayed entrance is due to end", async () => {
    vi.useFakeTimers();
    entrance(animation("running", 5850));
    const { seen } = phases();

    await vi.advanceTimersByTimeAsync(6849);
    expect(seen).toEqual(["running"]);
    await vi.advanceTimersByTimeAsync(1);
    expect(seen).toEqual(["running", "finished"]);
  });

  it("replays this page, or every page from the greeting page, by forgetting visits", async () => {
    sessionStorage.setItem("visited-pages", JSON.stringify([location.pathname, "/elsewhere"]));
    entrance();
    const { control } = phases();

    localStorage.setItem("greeted", "1");
    control.replay();
    expect(JSON.parse(sessionStorage.getItem("visited-pages") ?? "")).toEqual(["/elsewhere"]);
    expect(localStorage.getItem("greeted")).toBe("1");
    control.replay(true);
    expect(JSON.parse(sessionStorage.getItem("visited-pages") ?? "")).toEqual([]);
    expect(localStorage.getItem("greeted")).toBeNull();
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledTimes(2));
    expect(vi.mocked(navigate).mock.calls).toEqual([
      [location.href, { history: "replace" }],
      ["/greeting", { history: "replace" }],
    ]);
  });

  it("reports nothing once stopped", async () => {
    const fade = animation();
    entrance(fade);
    const { seen, control } = phases();

    control.stop();
    fade.end();
    await flush();

    expect(seen).toEqual(["running"]);
  });
});

describe("the entrance in global.css", () => {
  const css = readFileSync("src/styles/global.css", "utf8");

  function block(source: string, opener: string) {
    const start = source.indexOf(opener);
    if (start === -1) return "";
    let depth = 0;
    for (let index = start + opener.length - 1; index < source.length; index += 1) {
      if (source[index] === "{") depth += 1;
      if (source[index] === "}") depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
    return "";
  }

  it("gates the same selector the scripts watch", () => {
    expect(css).toContain(`:is(${ENTRANCE_SELECTOR}) {`);
  });

  it("carries the skip, revisit, flight, greeting and reduced-motion off-switches", () => {
    const rule = block(css, `:is(${ENTRANCE_SELECTOR}) {`);

    expect(rule).toContain('html[data-motion="skipped"] &');
    expect(rule).toContain('html[data-motion="revisit"] &');
    expect(rule).toContain("html[data-flight] &");
    expect(rule).toContain("html[data-greeting] &");
    expect(block(rule, "@media (prefers-reduced-motion: reduce) {")).toContain("animation: none");
  });

  it("animates with the keyframes the fold looks for", () => {
    for (const name of ENTRANCE_KEYFRAMES) expect(css).toContain(`@keyframes ${name} {`);
  });
});
