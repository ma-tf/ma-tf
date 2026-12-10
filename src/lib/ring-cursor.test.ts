// @vitest-environment happy-dom
import { startRingCursor, stepSpring } from "@lib/ring-cursor";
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

let frames: FrameRequestCallback[];
let under: Element | null;
let stop: () => void;

function stubMedia({ fine = true, reduced = false } = {}) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(pointer: fine)" ? fine : query.includes("reduce") && reduced,
  }));
}

function flush() {
  const pending = frames;
  frames = [];
  for (const frame of pending) frame(0);
}

const host = () => document.querySelector<HTMLElement>("[data-ring-cursor]") as HTMLElement;
const ring = () => host().querySelector<HTMLElement>("[data-ring-cursor-ring]") as HTMLElement;
const dot = () => host().querySelector<HTMLElement>("[data-ring-cursor-dot]") as HTMLElement;

const move = (clientX: number, clientY: number, pointerType = "mouse") =>
  document.dispatchEvent(new PointerEvent("pointermove", { clientX, clientY, pointerType }));

beforeEach(() => {
  frames = [];
  under = null;
  stop = () => undefined;
  document.body.innerHTML = `<div data-ring-cursor aria-hidden="true"></div><a href="/" id="link">Home</a><p id="plain"></p>`;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
  vi.stubGlobal("cancelAnimationFrame", () => {
    frames = [];
  });
  document.elementFromPoint = () => under;
});

afterEach(() => {
  stop();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.cursor;
});

describe("startRingCursor", () => {
  it("leaves coarse pointers on the native cursor with no layer", () => {
    stubMedia({ fine: false });
    stop = startRingCursor();
    expect(host().childElementCount).toBe(0);
    expect(document.documentElement.dataset.cursor).toBeUndefined();
  });

  it("does nothing on a page without the host", () => {
    stubMedia();
    host().remove();
    stop = startRingCursor();
    expect(document.documentElement.dataset.cursor).toBeUndefined();
  });

  it("hides the system cursor and draws the ring and dot, hidden until the pointer moves", () => {
    stubMedia();
    stop = startRingCursor();
    expect(document.documentElement.dataset.cursor).toBe("ring");
    expect(ring()).toBeTruthy();
    expect(dot()).toBeTruthy();
    expect(host().hasAttribute("data-visible")).toBe(false);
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
    expect(host().hasAttribute("data-visible")).toBe(true);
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
    under = document.getElementById("link");
    flush();
    expect(host().dataset.state).toBe("pointer");
  });

  it("jumps between sizes under reduced motion", () => {
    stubMedia({ reduced: true });
    stop = startRingCursor();
    move(100, 50);
    flush();
    under = document.getElementById("link");
    flush();
    expect(ring().style.width).toBe("36px");
  });

  it("ignores touch", () => {
    stubMedia();
    stop = startRingCursor();
    move(100, 50, "touch");
    expect(host().hasAttribute("data-visible")).toBe(false);
    expect(frames).toHaveLength(0);
  });

  it("hides when the pointer leaves the window and when the window blurs", () => {
    stubMedia();
    stop = startRingCursor();
    move(100, 50);
    document.dispatchEvent(new MouseEvent("mouseout", { relatedTarget: document.body }));
    expect(host().hasAttribute("data-visible")).toBe(true);
    document.dispatchEvent(new MouseEvent("mouseout"));
    expect(host().hasAttribute("data-visible")).toBe(false);
    move(100, 50);
    window.dispatchEvent(new Event("blur"));
    expect(host().hasAttribute("data-visible")).toBe(false);
    expect(frames).toHaveLength(0);
  });

  it("keeps the system cursor hidden on the next page", () => {
    stubMedia();
    stop = startRingCursor();
    const newDocument = document.implementation.createHTMLDocument();
    document.dispatchEvent(Object.assign(new Event("astro:before-swap"), { newDocument }));
    expect(newDocument.documentElement.dataset.cursor).toBe("ring");
  });

  it("removes itself when stopped", () => {
    stubMedia();
    stop = startRingCursor();
    stop();
    expect(host().childElementCount).toBe(0);
    expect(document.documentElement.dataset.cursor).toBeUndefined();
    move(100, 50);
    expect(frames).toHaveLength(0);
  });
});
