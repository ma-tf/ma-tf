// @vitest-environment happy-dom
import { drawRingCursor, springBox, startRingCursor, stepSpring } from "@lib/ring-cursor";
import * as cursorState from "@lib/ring-cursor-state";
import { RING_CURSOR, startRootState } from "@lib/root-state";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

describe("stepSpring", () => {
  it("stays put at rest on its target", () => {
    expect(stepSpring(40, 0, 40)).toEqual([40, 0]);
  });

  it("settles on a moved target", () => {
    let value = 0;
    let velocity = 0;
    for (let step = 0; step < 60; step++) [value, velocity] = stepSpring(value, velocity, 100);
    expect(value).toBeCloseTo(100, 1);
    expect(velocity).toBeCloseTo(0, 1);
  });

  it("lags behind on the first step", () => {
    const [value] = stepSpring(0, 0, 100);
    expect(value).toBeGreaterThan(0);
    expect(value).toBeLessThan(100);
  });
});

describe("springBox", () => {
  it("jumps the whole box to its goal and stops it when instant", () => {
    const box = { x: 0, y: 0, width: 20, height: 20 };
    const velocity = { x: 5, y: 5, width: 1, height: 1 };
    const goal = { x: 100, y: 50, width: 36, height: 36 };
    springBox(box, velocity, goal, true);
    expect(box).toEqual(goal);
    expect(velocity).toEqual({ x: 0, y: 0, width: 0, height: 0 });
  });

  it("springs every side of the box towards its goal otherwise", () => {
    const box = { x: 0, y: 0, width: 20, height: 20 };
    const velocity = { x: 0, y: 0, width: 0, height: 0 };
    springBox(box, velocity, { x: 100, y: 50, width: 36, height: 12 }, false);
    expect(box.x).toBeGreaterThan(0);
    expect(box.x).toBeLessThan(100);
    expect(box.width).toBeGreaterThan(20);
    expect(box.height).toBeLessThan(20);
  });
});

let frames: FrameRequestCallback[];
let hit: Element | null;
let stop: () => void;
let fineQuery: { matches: boolean; listeners: Set<() => void> };

function stubMedia({ fine = true, reduced = false } = {}) {
  fineQuery = { matches: fine, listeners: new Set() };
  vi.stubGlobal("matchMedia", (query: string) =>
    query === "(pointer: fine)"
      ? {
          get matches() {
            return fineQuery.matches;
          },
          addEventListener: (_: string, listener: () => void) => fineQuery.listeners.add(listener),
          removeEventListener: (_: string, listener: () => void) =>
            fineQuery.listeners.delete(listener),
        }
      : { matches: query.includes("reduce") && reduced },
  );
}

function switchPointer(fine: boolean) {
  fineQuery.matches = fine;
  for (const listener of fineQuery.listeners) listener();
}

function flush() {
  const pending = frames;
  frames = [];
  for (const frame of pending) frame(0);
}

const host = () => document.querySelector<HTMLElement>("[data-ring-cursor]") as HTMLElement;
const ring = () => host().querySelector<HTMLElement>("[data-ring-cursor-ring]") as HTMLElement;
const dot = () => host().querySelector<HTMLElement>("[data-ring-cursor-dot]") as HTMLElement;
const cursor = () => document.documentElement.dataset.cursor;
const visible = () => host().hasAttribute("data-visible");

const move = (clientX: number, clientY: number, pointerType = "mouse") =>
  document.dispatchEvent(new PointerEvent("pointermove", { clientX, clientY, pointerType }));

beforeEach(() => {
  frames = [];
  hit = null;
  stop = () => undefined;
  document.body.innerHTML = `<div data-ring-cursor aria-hidden="true"></div><a href="/" id="link">Home</a><p id="plain"></p>`;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
  vi.stubGlobal("cancelAnimationFrame", () => {
    frames = [];
  });
  document.elementFromPoint = () => hit;
});

afterEach(() => {
  stop();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete document.documentElement.dataset.cursor;
});

describe("startRingCursor", () => {
  it("leaves coarse pointers on the native cursor with no layer", () => {
    stubMedia({ fine: false });
    stop = startRingCursor();
    expect(host().childElementCount).toBe(0);
    expect(cursor()).toBeUndefined();
  });

  it("does nothing on a page without the host", () => {
    stubMedia();
    host().remove();
    stop = startRingCursor();
    expect(cursor()).toBeUndefined();
  });

  it("hides the system cursor and draws the ring and dot, hidden until the pointer moves", () => {
    stubMedia();
    stop = startRingCursor();
    expect(cursor()).toBe(RING_CURSOR);
    expect(ring()).toBeTruthy();
    expect(dot()).toBeTruthy();
    expect(visible()).toBe(false);
  });

  it("never draws a second ring", () => {
    stubMedia();
    stop = startRingCursor();
    const again = startRingCursor();
    expect(host().childElementCount).toBe(2);
    again();
    expect(host().childElementCount).toBe(2);
  });

  it("appears on the first move with the ring centred on the pointer", () => {
    stubMedia();
    stop = startRingCursor();
    move(100, 50);
    flush();
    expect(visible()).toBe(true);
    expect(host().dataset.state).toBe("default");
    expect(ring().style.width).toBe("20px");
    expect(ring().style.transform).toBe("translate3d(90px, 40px, 0)");
    expect(dot().style.transform).toBe("translate3d(100px, 50px, 0)");
  });

  it("springs the ring after the pointer while the dot tracks it exactly", () => {
    stubMedia();
    stop = startRingCursor();
    move(100, 50);
    flush();
    move(200, 50);
    flush();
    expect(dot().style.transform).toBe("translate3d(200px, 50px, 0)");
    expect(ring().style.transform).not.toBe("translate3d(190px, 40px, 0)");
  });

  it("follows the element under a still pointer", () => {
    stubMedia();
    stop = startRingCursor();
    move(100, 50);
    flush();
    expect(host().dataset.state).toBe("default");
    hit = document.getElementById("link");
    flush();
    expect(host().dataset.state).toBe("pointer");
  });

  it("jumps between sizes under reduced motion", () => {
    stubMedia({ reduced: true });
    stop = startRingCursor();
    move(100, 50);
    flush();
    hit = document.getElementById("link");
    flush();
    expect(ring().style.width).toBe("36px");
  });

  it("ignores touch", () => {
    stubMedia();
    stop = startRingCursor();
    move(100, 50, "touch");
    expect(visible()).toBe(false);
    expect(frames).toHaveLength(0);
  });

  it("hides when the pointer leaves the window and when the window blurs", () => {
    stubMedia();
    stop = startRingCursor();
    move(100, 50);
    document.dispatchEvent(new MouseEvent("mouseout", { relatedTarget: document.body }));
    expect(visible()).toBe(true);
    document.dispatchEvent(new MouseEvent("mouseout"));
    expect(visible()).toBe(false);
    move(100, 50);
    window.dispatchEvent(new Event("blur"));
    expect(visible()).toBe(false);
    expect(frames).toHaveLength(0);
  });

  it("hides when the pointer enters an iframe and returns on the next move", () => {
    stubMedia();
    stop = startRingCursor();
    const frame = document.createElement("iframe");
    move(100, 50);
    document.dispatchEvent(new MouseEvent("mouseout", { relatedTarget: frame }));
    expect(visible()).toBe(false);
    expect(frames).toHaveLength(0);
    move(100, 50);
    expect(visible()).toBe(true);
    hit = frame;
    flush();
    expect(visible()).toBe(false);
    expect(frames).toHaveLength(0);
  });

  it("gives the system cursor back when a frame fails", () => {
    stubMedia();
    stop = startRingCursor();
    move(100, 50);
    document.elementFromPoint = () => {
      throw new Error("hit test failed");
    };
    expect(flush).toThrow("hit test failed");
    expect(cursor()).toBeUndefined();
    expect(host().childElementCount).toBe(0);
    expect(frames).toHaveLength(0);
    move(120, 50);
    expect(frames).toHaveLength(0);
  });

  it("reports a failed frame to its owner", () => {
    stubMedia();
    const fail = vi.fn();
    stop = drawRingCursor(host(), fail);
    move(100, 50);
    document.elementFromPoint = () => {
      throw new Error("hit test failed");
    };
    expect(flush).toThrow("hit test failed");
    expect(fail).toHaveBeenCalledOnce();
  });

  it("follows the pointer becoming fine or coarse", () => {
    stubMedia({ fine: false });
    stop = startRingCursor();
    switchPointer(true);
    expect(cursor()).toBe(RING_CURSOR);
    expect(host().childElementCount).toBe(2);
    move(100, 50);
    switchPointer(false);
    expect(cursor()).toBeUndefined();
    expect(host().childElementCount).toBe(0);
    expect(frames).toHaveLength(0);
    move(100, 50);
    expect(frames).toHaveLength(0);
    switchPointer(true);
    expect(host().childElementCount).toBe(2);
  });

  it("checks for prose only when the pointer, the element under it or the scroll changes", () => {
    stubMedia();
    const proseAt = vi.spyOn(cursorState, "proseAt").mockReturnValue(true);
    stop = startRingCursor();
    hit = document.getElementById("plain");
    move(100, 50);
    flush();
    flush();
    flush();
    expect(proseAt).toHaveBeenCalledTimes(1);
    expect(host().dataset.state).toBe("text");
    move(110, 50);
    flush();
    expect(proseAt).toHaveBeenCalledTimes(2);
    document.dispatchEvent(new Event("scroll"));
    flush();
    expect(proseAt).toHaveBeenCalledTimes(3);
    hit = document.body;
    flush();
    expect(proseAt).toHaveBeenCalledTimes(4);
  });

  it("checks a still pointer for prose again after a while", () => {
    stubMedia();
    const proseAt = vi.spyOn(cursorState, "proseAt").mockReturnValue(false);
    stop = startRingCursor();
    hit = document.getElementById("plain");
    move(100, 50);
    for (let step = 0; step < 30; step++) flush();
    expect(proseAt.mock.calls.length).toBeGreaterThan(1);
    expect(proseAt.mock.calls.length).toBeLessThan(5);
  });

  it("holds its state while a view transition covers the page", () => {
    stubMedia();
    vi.stubGlobal("CSS", { supports: () => true });
    let transitioning = false;
    vi.spyOn(document.documentElement, "matches").mockImplementation(() => transitioning);
    stop = startRingCursor();
    hit = document.getElementById("link");
    move(100, 50);
    flush();
    expect(host().dataset.state).toBe("pointer");
    transitioning = true;
    hit = document.documentElement;
    flush();
    expect(host().dataset.state).toBe("pointer");
    transitioning = false;
    flush();
    expect(host().dataset.state).toBe("default");
  });

  it("keeps the system cursor hidden on the next page", () => {
    stubMedia();
    startRootState();
    stop = startRingCursor();
    const newDocument = document.implementation.createHTMLDocument();
    document.dispatchEvent(
      Object.assign(new Event("astro:before-swap"), {
        newDocument,
        to: new URL("https://m4t.tf/"),
      }),
    );
    expect(newDocument.documentElement.dataset.cursor).toBe(RING_CURSOR);
  });

  it("removes itself when stopped", () => {
    stubMedia();
    stop = startRingCursor();
    stop();
    expect(host().childElementCount).toBe(0);
    expect(cursor()).toBeUndefined();
    expect(fineQuery.listeners.size).toBe(0);
    move(100, 50);
    expect(frames).toHaveLength(0);
  });
});
