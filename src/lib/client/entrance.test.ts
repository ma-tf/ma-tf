// @vitest-environment happy-dom
import {
  ENTRANCE_KEYFRAMES,
  ENTRANCE_SELECTOR,
  afterFlight,
  createScriptedEntrance,
  entranceDeclined,
  finishScriptedEntrances,
  pageHasEntrance,
  scriptedEntranceRunning,
  watchScriptedEntrances,
} from "@lib/client/entrance";
import { prefersReducedMotion } from "@lib/client/reduced-motion";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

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
});

describe("entranceDeclined", () => {
  it("lets an entrance play on a first visit with motion allowed", () => {
    expect(prefersReducedMotion()).toBe(false);
    expect(entranceDeclined()).toBe(false);
  });

  it("declines under reduced motion", () => {
    mockReduced(true);
    expect(prefersReducedMotion()).toBe(true);
    expect(entranceDeclined()).toBe(true);
  });

  it("declines on a skip or a revisit", () => {
    for (const motion of ["skipped", "revisit"]) {
      html().dataset.motion = motion;
      expect(entranceDeclined()).toBe(true);
    }
  });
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

describe("afterFlight", () => {
  const mutations = () => new Promise((resolve) => setTimeout(resolve, 0));

  it("starts at once when no flight is under way", () => {
    const start = vi.fn();

    afterFlight(start);

    expect(start).toHaveBeenCalledOnce();
  });

  it("holds the start until the flight lands", async () => {
    html().dataset.flight = "right";
    const start = vi.fn();

    afterFlight(start);
    html().dataset.flight = "left";
    await mutations();
    expect(start).not.toHaveBeenCalled();

    delete html().dataset.flight;
    await mutations();
    expect(start).toHaveBeenCalledOnce();

    html().dataset.flight = "back";
    delete html().dataset.flight;
    await mutations();
    expect(start).toHaveBeenCalledOnce();
  });

  it("never starts once cancelled", async () => {
    html().dataset.flight = "pan";
    const start = vi.fn();

    afterFlight(start)();
    delete html().dataset.flight;
    await mutations();

    expect(start).not.toHaveBeenCalled();
  });
});

describe("scripted entrances", () => {
  function scripted() {
    const finish = vi.fn(() => entrance.end());
    const entrance = createScriptedEntrance(finish);
    entrance.start();
    return { entrance, finish };
  }

  it("runs from its start until it ends, telling every watcher", () => {
    const seen: boolean[] = [];
    const stop = watchScriptedEntrances((started) => seen.push(started));

    const { entrance } = scripted();
    expect(scriptedEntranceRunning()).toBe(true);
    entrance.end();
    entrance.end();

    expect(scriptedEntranceRunning()).toBe(false);
    expect(seen).toEqual([true, false]);
    stop();
  });

  it("finishes every running entrance at once", () => {
    const first = scripted();
    const second = scripted();

    finishScriptedEntrances();

    expect(first.finish).toHaveBeenCalledOnce();
    expect(second.finish).toHaveBeenCalledOnce();
    expect(scriptedEntranceRunning()).toBe(false);
  });

  it("stays running while another entrance has not ended", () => {
    const first = scripted();
    scripted();

    first.entrance.end();

    expect(scriptedEntranceRunning()).toBe(true);
  });

  it("registers nothing until it starts", () => {
    const finish = vi.fn();
    createScriptedEntrance(finish);

    finishScriptedEntrances();

    expect(scriptedEntranceRunning()).toBe(false);
    expect(finish).not.toHaveBeenCalled();
  });

  it("drops a cancelled entrance silently and never finishes it", () => {
    const watcher = vi.fn();
    const { entrance, finish } = scripted();
    const stop = watchScriptedEntrances(watcher);

    entrance.cancel();
    finishScriptedEntrances();

    expect(scriptedEntranceRunning()).toBe(false);
    expect(finish).not.toHaveBeenCalled();
    expect(watcher).not.toHaveBeenCalled();
    stop();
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

  it("carries the skip, revisit, flight and reduced-motion off-switches", () => {
    const rule = block(css, `:is(${ENTRANCE_SELECTOR}) {`);

    expect(rule).toContain('html[data-motion="skipped"] &');
    expect(rule).toContain('html[data-motion="revisit"] &');
    expect(rule).toContain("html[data-flight] &");
    expect(block(rule, "@media (prefers-reduced-motion: reduce) {")).toContain("animation: none");
  });

  it("animates with the keyframes the fold looks for", () => {
    for (const name of ENTRANCE_KEYFRAMES) expect(css).toContain(`@keyframes ${name} {`);
  });
});
