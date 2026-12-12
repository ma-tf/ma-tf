import type { LeavingCard } from "@features/home/runtime/flight";

import {
  createCursorLayer,
  easeToward,
  passageOffset,
  ridePoint,
  type View,
} from "@features/cursors/cursor-layer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

describe("easeToward", () => {
  it("moves part of the way on one frame", () => {
    const next = easeToward({ x: 0, y: 0 }, { x: 100, y: 50 }, 16);
    expect(next.x).toBeGreaterThan(0);
    expect(next.x).toBeLessThan(100);
    expect(next.y / next.x).toBeCloseTo(0.5);
  });

  it("lands exactly on the target rather than stopping short", () => {
    let point = { x: 0, y: 0 };
    for (let frame = 0; frame < 30; frame++) point = easeToward(point, { x: 240, y: -80 }, 16);
    expect(point).toEqual({ x: 240, y: -80 });
  });

  it("covers the same ground whatever the frame rate", () => {
    const target = { x: 100, y: 0 };
    let fast = { x: 0, y: 0 };
    for (let frame = 0; frame < 4; frame++) fast = easeToward(fast, target, 8);
    let slow = { x: 0, y: 0 };
    for (let frame = 0; frame < 2; frame++) slow = easeToward(slow, target, 16);
    expect(fast.x).toBeCloseTo(slow.x, 6);
  });
});

describe("passageOffset", () => {
  const view: View = { x: 500, y: 400, focal: 400, width: 1000, height: 800 };

  it("shrinks a dot deeper along its line to the passage's vanishing point", () => {
    const end = passageOffset(["deeper", 0.25, 0.5], { x: 100, y: 400 }, view);
    expect(end).toEqual({ x: 0.8 * 500, y: 0.8 * -200, scale: 0.2, opacity: 0 });
  });

  it("grows a dot going back away from the vanishing point", () => {
    const end = passageOffset(["back", 0, 0], { x: 600, y: 400 }, view);
    expect(end).toMatchObject({ x: 200, scale: 3, opacity: 0 });
    expect(end.y).toBeCloseTo(0);
  });

  it("runs a sideways or pan passage to just past the edge of its heading", () => {
    expect(passageOffset(["sideways", -1, 0], { x: 300, y: 100 }, view)).toEqual({
      x: -312,
      y: 0,
      scale: 1,
      opacity: 1,
    });
    const pan = passageOffset(["pan", 0.6, 0.8], { x: 500, y: 400 }, view);
    expect(pan.x).toBeCloseTo((412 / 0.8) * 0.6);
    expect(pan.y).toBeCloseTo(-412);
  });
});

describe("ridePoint", () => {
  it("carries a point with the leaving card, about the card's origin", () => {
    const card: LeavingCard = {
      x: 10,
      y: -20,
      scale: 2,
      opacity: 1,
      t: 0.1,
      origin: { x: 500, y: 400 },
    };
    expect(ridePoint({ x: 600, y: 300 }, card)).toEqual({ x: 710, y: 180 });
  });
});

type FakeAnimation = {
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
  onfinish: (() => void) | null;
  cancel: () => void;
};

class FakeNode {
  dataset: Record<string, string> = {};
  style = { translate: "", transform: "", opacity: "" };
  hidden = false;
  host: FakeNode | null = null;
  children: FakeNode[] = [];
  animations: FakeAnimation[] = [];

  animate(keyframes: Keyframe[], options: KeyframeAnimationOptions) {
    const animation: FakeAnimation = {
      keyframes,
      options,
      onfinish: null,
      cancel: () => this.animations.splice(this.animations.indexOf(animation), 1),
    };
    this.animations.push(animation);
    return animation;
  }

  getAnimations() {
    return [...this.animations];
  }

  append(child: FakeNode) {
    child.remove();
    child.host = this;
    this.children.push(child);
  }

  remove() {
    if (!this.host) return;
    const index = this.host.children.indexOf(this);
    if (index >= 0) this.host.children.splice(index, 1);
    this.host = null;
  }

  all(): FakeNode[] {
    return this.children.flatMap((child) => [child, ...child.all()]);
  }

  querySelector(selector: string) {
    const id = /\[data-live-cursor="([^"]+)"\]/.exec(selector)?.[1];
    return id ? (this.all().find((dot) => dot.dataset.liveCursor === id) ?? null) : null;
  }
}

class FakeHost extends FakeNode {}

const VIEW: View = { x: 500, y: 400, focal: 400, width: 1000, height: 800 };
const view = () => VIEW;

let frames: Map<number, FrameRequestCallback>;
let now: number;
let anchor: { getBoundingClientRect: () => DOMRect };
let host: FakeHost;
let rect: { left: number; top: number; width: number; height: number };

function step(ms = 16) {
  now += ms;
  const pending = [...frames.values()];
  frames.clear();
  for (const callback of pending) callback(now);
}

function dot(id: string) {
  return host.querySelector(`[data-live-cursor="${id}"]`);
}

function fades(id: string) {
  return (dot(id)?.animations ?? []).map(({ keyframes }) => keyframes.map((key) => key.opacity));
}

function at(id: string) {
  const match = /^(-?[\d.]+)px (-?[\d.]+)px$/.exec(dot(id)?.style.translate ?? "");
  return match ? { x: Number(match[1]), y: Number(match[2]) } : null;
}

beforeEach(() => {
  frames = new Map();
  now = 0;
  let next = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(++next, callback);
    return next;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  vi.stubGlobal("getComputedStyle", () => ({
    getPropertyValue: () => " cubic-bezier(0, 1, 0, 1)",
  }));
  vi.stubGlobal("window", Object.assign(new EventTarget(), { innerWidth: 1000, innerHeight: 800 }));
  rect = { left: 100, top: 200, width: 400, height: 100 };
  anchor = {
    getBoundingClientRect: () => ({ ...rect, x: rect.left, y: rect.top }) as DOMRect,
  };
  host = new FakeHost();
  vi.stubGlobal("document", {
    createElement: () => new FakeNode(),
    querySelectorAll: () => [anchor],
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("createCursorLayer", () => {
  it("draws a dot where its anchor puts it on first sight", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement, view);
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 });
    expect(at("a1")).toEqual({ x: 300, y: 250 });
    layer.dispose();
  });

  it("fades in a cursor that arrives, once, with the theme's ease-out", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement, view);
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 });
    layer.show("a1", { anchor: 0, x: 0.6, y: 0.5 });
    expect(fades("a1")).toEqual([[0, 1]]);
    const options = dot("a1")?.animations[0]?.options;
    expect(options?.easing).toBe("cubic-bezier(0, 1, 0, 1)");
    expect(options?.duration).toBeLessThanOrEqual(200);
    layer.dispose();
  });

  it("places a cursor from a snapshot without a fade", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement, view);
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 }, { fade: false });
    layer.show("a1", { anchor: 0, x: 0.6, y: 0.5 });
    expect(fades("a1")).toEqual([]);
    layer.dispose();
  });

  it("fades out a cursor that leaves and takes it out of the DOM once faded", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement, view);
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 }, { fade: false });
    const leaving = dot("a1");
    layer.remove("a1");

    expect(leaving?.animations.map(({ keyframes }) => keyframes.map((key) => key.opacity))).toEqual(
      [[1, 0]],
    );
    expect(leaving?.animations[0]?.options.duration).toBeLessThanOrEqual(250);
    expect(host.children).toEqual([leaving]);

    leaving?.animations[0]?.onfinish?.();
    expect(host.children).toHaveLength(0);
    layer.dispose();
  });

  it("clears a fading cursor at once rather than waiting for its fade", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement, view);
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 });
    layer.show("b2", { anchor: 0, x: 0.2, y: 0.5 });
    layer.remove("a1");
    layer.clear();
    expect(host.children).toHaveLength(0);
    layer.dispose();
  });

  it("sends a departing cursor down its passage, then removes it", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement, view);
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 }, { fade: false });
    const leaving = dot("a1");
    layer.depart("a1", ["sideways", 1, 0]);

    const [animation] = leaving?.animations ?? [];
    expect(animation?.keyframes).toEqual([
      { transform: "translate(0px, 0px) scale(1)", opacity: 1 },
      { transform: "translate(712px, 0px) scale(1)", opacity: 1 },
    ]);
    expect(animation?.options).toMatchObject({ duration: 450, easing: "cubic-bezier(0, 1, 0, 1)" });
    expect(host.children).toEqual([leaving]);
    animation?.onfinish?.();
    expect(host.children).toHaveLength(0);
    layer.dispose();
  });

  it("brings an arriving cursor in from its passage instead of fading it", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement, view);
    layer.expect("a1", ["back", 0, 0]);
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 });
    const [animation] = dot("a1")?.animations ?? [];
    expect(animation?.keyframes).toEqual([
      { transform: "translate(-400px, -300px) scale(3)", opacity: 0 },
      { transform: "translate(0px, 0px) scale(1)", opacity: 1 },
    ]);
    expect(at("a1")).toEqual({ x: 300, y: 250 });
    layer.dispose();
  });

  it("drops a hidden cursor at once rather than sending it down a passage", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement, view);
    rect = { left: 0, top: 0, width: 0, height: 0 };
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 });
    layer.depart("a1", ["deeper", 0, 0]);
    expect(host.children).toHaveLength(0);
    layer.dispose();
  });

  it("rides the leaving card, fading early, holds new cursors and restores them when it ends", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement, view);
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 }, { fade: false });
    const rider = dot("a1");
    let card: LeavingCard | undefined = {
      x: 0,
      y: 0,
      scale: 1,
      opacity: 1,
      t: 0,
      origin: { x: 500, y: 400 },
    };
    layer.ride(() => card);
    layer.clear();
    layer.show("b2", { anchor: -1, x: 0.5, y: 0.5 });
    const held = dot("b2");
    expect(held?.style.opacity).toBe("0");
    expect(held?.animations).toHaveLength(0);

    step();
    expect(rider?.style.translate).toBe("300px 250px");
    expect(rider?.style.opacity).toBe("1");
    card = { ...card, x: 0, y: -50, scale: 2, opacity: 1, t: 0.15 };
    step();
    expect(rider?.style.translate).toBe("100px 50px");
    expect(rider?.style.transform).toBe("scale(2)");
    expect(rider?.style.opacity).toBe("0.5");

    card = undefined;
    step();
    expect(host.all()).not.toContain(rider);
    expect(host.children).toEqual([held]);
    expect(held?.style.opacity).toBe("");
    expect(held?.animations.map(({ keyframes }) => keyframes.map((key) => key.opacity))).toEqual([
      [0, 1],
    ]);
    layer.dispose();
  });

  it("ends a ride at once when no flight is running", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement, view);
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 }, { fade: false });
    layer.ride(() => undefined);
    step();
    expect(host.children).toHaveLength(0);
    layer.dispose();
  });

  it("eases to each new point and stops its frame loop once there", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement, view);
    layer.show("a1", { anchor: 0, x: 0, y: 0 });
    layer.show("a1", { anchor: 0, x: 1, y: 1 });

    step();
    const first = at("a1");
    expect(first?.x).toBeGreaterThan(100);
    expect(first?.x).toBeLessThan(500);

    for (let frame = 0; frame < 40; frame++) step();
    expect(at("a1")).toEqual({ x: 500, y: 300 });
    expect(frames.size).toBe(0);
    layer.dispose();
  });

  it("re-projects every cursor when the page scrolls", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement, view);
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 });

    rect = { ...rect, top: -100 };
    window.dispatchEvent(new Event("scroll"));

    expect(at("a1")).toEqual({ x: 300, y: -50 });
    layer.dispose();
  });

  it("follows an anchor that keeps moving after the reader's pointer moves", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement, view);
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 });

    window.dispatchEvent(new Event("pointermove"));
    step();
    for (let frame = 1; frame <= 5; frame++) {
      rect = { ...rect, left: 100 + frame * 2, top: 200 - frame };
      step();
      expect(at("a1")).toEqual({ x: 300 + frame * 2, y: 250 - frame });
    }

    for (let frame = 0; frame < 5; frame++) step();
    expect(frames.size).toBe(0);
    layer.dispose();
  });

  it("hides a cursor whose anchor is not rendered and shows it again once it is", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement, view);
    rect = { left: 0, top: 0, width: 0, height: 0 };
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 });
    expect(dot("a1")?.hidden).toBe(true);

    rect = { left: 100, top: 200, width: 400, height: 100 };
    window.dispatchEvent(new Event("resize"));
    expect(dot("a1")?.hidden).toBe(false);
    expect(at("a1")).toEqual({ x: 300, y: 250 });
    layer.dispose();
  });

  it("removes one cursor, clears them all, and leaves no frame loop after dispose", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement, view);
    layer.show("a1", { anchor: 0, x: 0, y: 0 });
    layer.show("b2", { anchor: -1, x: 0.5, y: 0.5 });
    layer.remove("a1");
    dot("a1")?.animations.at(-1)?.onfinish?.();
    expect(dot("a1")).toBeNull();
    expect(at("b2")).toEqual({ x: 500, y: 400 });

    layer.show("b2", { anchor: -1, x: 0, y: 0 });
    layer.dispose();
    expect(host.children).toHaveLength(0);
    expect(frames.size).toBe(0);

    window.dispatchEvent(new Event("scroll"));
    expect(host.children).toHaveLength(0);
  });

  it("caps how many cursors it draws", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement, view);
    for (let index = 0; index < 40; index++) {
      layer.show(`p${index}`, { anchor: -1, x: 0.5, y: 0.5 });
    }
    expect(host.children.length).toBeLessThanOrEqual(20);
    layer.clear();
    expect(host.children).toHaveLength(0);
    layer.dispose();
  });
});
