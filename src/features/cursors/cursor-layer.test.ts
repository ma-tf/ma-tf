import { createCursorLayer, easeToward } from "@features/cursors/cursor-layer";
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

type FakeAnimation = {
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
  onfinish: (() => void) | null;
};

class FakeDot {
  dataset: Record<string, string> = {};
  style = { transform: "" };
  hidden = false;
  host: FakeHost | null = null;
  animations: FakeAnimation[] = [];

  animate(keyframes: Keyframe[], options: KeyframeAnimationOptions) {
    const animation: FakeAnimation = { keyframes, options, onfinish: null };
    this.animations.push(animation);
    return animation;
  }

  remove() {
    if (!this.host) return;
    const index = this.host.children.indexOf(this);
    if (index >= 0) this.host.children.splice(index, 1);
    this.host = null;
  }
}

class FakeHost {
  children: FakeDot[] = [];

  append(dot: FakeDot) {
    dot.host = this;
    this.children.push(dot);
  }

  querySelector(selector: string) {
    const id = /\[data-live-cursor="([^"]+)"\]/.exec(selector)?.[1];
    return id ? (this.children.find((dot) => dot.dataset.liveCursor === id) ?? null) : null;
  }
}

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
  const match = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(dot(id)?.style.transform ?? "");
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
    createElement: () => new FakeDot(),
    querySelectorAll: () => [anchor],
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("createCursorLayer", () => {
  it("draws a dot where its anchor puts it on first sight", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement);
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 });
    expect(at("a1")).toEqual({ x: 300, y: 250 });
    layer.dispose();
  });

  it("fades in a cursor that arrives, once, with the theme's ease-out", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement);
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 });
    layer.show("a1", { anchor: 0, x: 0.6, y: 0.5 });
    expect(fades("a1")).toEqual([[0, 1]]);
    const options = dot("a1")?.animations[0]?.options;
    expect(options?.easing).toBe("cubic-bezier(0, 1, 0, 1)");
    expect(options?.duration).toBeLessThanOrEqual(200);
    layer.dispose();
  });

  it("places a cursor from a snapshot without a fade", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement);
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 }, { fade: false });
    layer.show("a1", { anchor: 0, x: 0.6, y: 0.5 });
    expect(fades("a1")).toEqual([]);
    layer.dispose();
  });

  it("fades out a cursor that leaves and takes it out of the DOM once faded", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement);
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
    const layer = createCursorLayer(host as unknown as HTMLElement);
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 });
    layer.show("b2", { anchor: 0, x: 0.2, y: 0.5 });
    layer.remove("a1");
    layer.clear();
    expect(host.children).toHaveLength(0);
    layer.dispose();
  });

  it("flies a cursor that navigated away off its nearest edge, then removes it", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement);
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 }, { fade: false });
    const flying = dot("a1");
    layer.flyOff("a1");

    expect(
      flying?.animations.map(({ keyframes }) => keyframes.map((key) => key.transform)),
    ).toEqual([["translate(300px, 250px)", "translate(300px, -12px)"]]);
    expect(flying?.animations[0]?.options.duration).toBeLessThanOrEqual(300);
    expect(host.children).toEqual([flying]);
    flying?.animations[0]?.onfinish?.();
    expect(host.children).toHaveLength(0);
    layer.dispose();
  });

  it("scatters every cursor away from a point and lets a clear leave them flying", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement);
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 }, { fade: false });
    layer.show("b2", { anchor: -1, x: 0.4, y: 0.5 }, { fade: false });
    const [a1, b2] = [dot("a1"), dot("b2")];
    layer.scatter({ x: 300, y: 400 });

    expect(a1?.animations.map(({ keyframes }) => keyframes.map((key) => key.transform))).toEqual([
      ["translate(300px, 250px)", "translate(300px, 90px)"],
      [undefined, undefined],
    ]);
    expect(a1?.animations[1]?.keyframes.map((key) => key.opacity)).toEqual([1, 0]);
    expect(b2?.animations[0]?.keyframes[1]?.transform).toBe("translate(560px, 400px)");

    layer.clear();
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 }, { fade: false });
    expect(host.children).toHaveLength(3);
    a1?.animations[0]?.onfinish?.();
    expect(host.children).toHaveLength(2);
    layer.dispose();
    expect(host.children).toHaveLength(0);
  });

  it("drops a hidden cursor at once rather than flying it", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement);
    rect = { left: 0, top: 0, width: 0, height: 0 };
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 });
    layer.show("b2", { anchor: 0, x: 0.2, y: 0.5 });
    layer.flyOff("a1");
    layer.scatter({ x: 0, y: 0 });
    expect(host.children).toHaveLength(0);
    layer.dispose();
  });

  it("eases to each new point and stops its frame loop once there", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement);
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
    const layer = createCursorLayer(host as unknown as HTMLElement);
    layer.show("a1", { anchor: 0, x: 0.5, y: 0.5 });

    rect = { ...rect, top: -100 };
    window.dispatchEvent(new Event("scroll"));

    expect(at("a1")).toEqual({ x: 300, y: -50 });
    layer.dispose();
  });

  it("follows an anchor that keeps moving after the reader's pointer moves", () => {
    const layer = createCursorLayer(host as unknown as HTMLElement);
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
    const layer = createCursorLayer(host as unknown as HTMLElement);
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
    const layer = createCursorLayer(host as unknown as HTMLElement);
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
    const layer = createCursorLayer(host as unknown as HTMLElement);
    for (let index = 0; index < 40; index++) {
      layer.show(`p${index}`, { anchor: -1, x: 0.5, y: 0.5 });
    }
    expect(host.children.length).toBeLessThanOrEqual(20);
    layer.clear();
    expect(host.children).toHaveLength(0);
    layer.dispose();
  });
});
