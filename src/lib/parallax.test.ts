// @vitest-environment happy-dom
import { holdPointerParallax, startParallax, startPointerParallax } from "@lib/parallax";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const originalMatchMedia = window.matchMedia.bind(window);
const root = document.documentElement;
let frames: FrameRequestCallback[] = [];
let animate: ReturnType<typeof vi.fn>;

function setMedia({ mobile = false, reduced = false }) {
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes("reduce") ? reduced : mobile,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }) as unknown as MediaQueryList;
}

function scopeElement() {
  const scope = document.querySelector<HTMLElement>("#scope");
  if (!scope) throw new Error("no scope");
  return scope;
}

function flushFrame() {
  const pending = frames;
  frames = [];
  for (const callback of pending) callback(0);
}

beforeEach(() => {
  document.body.innerHTML = "";
  root.classList.remove("parallax-active");
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  animate = vi.fn(() => ({ effect: { setKeyframes: vi.fn() } }));
  HTMLElement.prototype.animate = animate as unknown as HTMLElement["animate"];
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.matchMedia = originalMatchMedia;
});

describe("startParallax", () => {
  it("moves pointer layers toward the cursor on desktop", () => {
    setMedia({});
    document.body.innerHTML = '<div data-parallax="50"></div>';
    const stop = startParallax();

    window.dispatchEvent(new MouseEvent("mousemove", { clientX: 0, clientY: 0 }));
    expect(root.classList.contains("parallax-active")).toBe(true);

    flushFrame();
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.calls[0]?.[0]).toEqual([
      { transform: "translate(1px, 1px)" },
      { transform: "translate(1px, 1px)" },
    ]);

    stop();
    expect(root.classList.contains("parallax-active")).toBe(false);
  });

  it("stands down under reduced motion", () => {
    setMedia({ reduced: true });
    document.body.innerHTML = '<div data-parallax="50"></div>';
    const stop = startParallax();

    window.dispatchEvent(new MouseEvent("mousemove", { clientX: 0, clientY: 0 }));
    expect(root.classList.contains("parallax-active")).toBe(false);
    expect(frames).toHaveLength(0);

    stop();
  });

  it("drives scroll frames and push layers on mobile", () => {
    setMedia({ mobile: true });
    document.body.innerHTML =
      '<section data-parallax-scroll><div data-parallax-y="100"></div></section><div data-parallax-push></div>';
    const stop = startParallax();

    expect(root.classList.contains("parallax-active")).toBe(true);
    flushFrame();
    expect(animate).toHaveBeenCalledTimes(2);

    flushFrame();
    expect(root.classList.contains("parallax-active")).toBe(false);

    stop();
  });

  it("does nothing on a page without layers", () => {
    setMedia({});
    const stop = startParallax();

    window.dispatchEvent(new MouseEvent("mousemove", { clientX: 0, clientY: 0 }));
    expect(root.classList.contains("parallax-active")).toBe(false);

    stop();
  });
});

describe("startPointerParallax", () => {
  it("moves only the layers inside its scope, each by its own factor", () => {
    setMedia({});
    document.body.innerHTML =
      '<div data-parallax="50"></div><div id="scope"><div data-parallax="20"></div><div data-parallax="10"></div></div>';
    const scope = scopeElement();
    const stop = startPointerParallax(scope);

    window.dispatchEvent(new MouseEvent("mousemove", { clientX: 0, clientY: 0 }));
    flushFrame();

    expect(animate.mock.contexts).toEqual(Array.from(scope.children));
    expect(animate.mock.calls.map((call) => call[0]?.[0])).toEqual([
      { transform: "translate(0.4px, 0.4px)" },
      { transform: "translate(0.2px, 0.2px)" },
    ]);

    stop();
  });

  it("stands down on touch layouts", () => {
    setMedia({ mobile: true });
    document.body.innerHTML = '<div id="scope"><div data-parallax="20"></div></div>';
    const scope = scopeElement();
    const stop = startPointerParallax(scope);

    window.dispatchEvent(new MouseEvent("mousemove", { clientX: 0, clientY: 0 }));
    expect(frames).toHaveLength(0);

    stop();
  });
});

function trackTransforms() {
  const latest = new Map<Element, string>();
  HTMLElement.prototype.animate = function (this: HTMLElement, keyframes: Keyframe[]) {
    latest.set(this, String(keyframes[0]?.transform));
    return {
      effect: {
        setKeyframes: (next: Keyframe[]) => latest.set(this, String(next[0]?.transform)),
      },
    } as unknown as Animation;
  } as HTMLElement["animate"];
  return latest;
}

function settle() {
  for (let frame = 0; frame < 200 && frames.length > 0; frame++) flushFrame();
}

describe("holdPointerParallax", () => {
  it("freezes running drivers where they are and resumes from there", () => {
    setMedia({});
    document.body.innerHTML = '<div data-parallax="50"></div>';
    const layer = document.querySelector("[data-parallax]");
    const transforms = trackTransforms();
    const stop = startParallax();

    window.dispatchEvent(new MouseEvent("mousemove", { clientX: 0, clientY: 0 }));
    flushFrame();
    expect(transforms.get(layer!)).toBe("translate(1px, 1px)");

    const release = holdPointerParallax();
    window.dispatchEvent(new MouseEvent("mousemove", { clientX: 1024, clientY: 768 }));
    settle();
    expect(transforms.get(layer!)).toBe("translate(1px, 1px)");

    release();
    window.dispatchEvent(new MouseEvent("mousemove", { clientX: 0, clientY: 0 }));
    flushFrame();
    const [x, y] = (transforms.get(layer!)?.match(/-?[\d.]+/g) ?? []).map(Number);
    expect(x).toBeCloseTo(1.95);
    expect(y).toBeCloseTo(1.95);

    stop();
  });

  it("leaves drivers started after the hold free", () => {
    setMedia({});
    document.body.innerHTML =
      '<div id="page" data-parallax="50"></div><div id="scope"><div data-parallax="20"></div></div>';
    const transforms = trackTransforms();
    const stopPage = startParallax();
    const release = holdPointerParallax();
    const scope = scopeElement();
    const stopScope = startPointerParallax(scope);

    window.dispatchEvent(new MouseEvent("mousemove", { clientX: 0, clientY: 0 }));
    flushFrame();

    expect(transforms.get(document.querySelector("#page")!)).toBeUndefined();
    expect(transforms.get(scope.firstElementChild!)).toBe("translate(0.4px, 0.4px)");

    stopScope();
    release();
    stopPage();
  });

  it("leaves a driver stopped before the hold out of it, so a reopened one is free", () => {
    setMedia({});
    document.body.innerHTML = '<div id="scope"><div data-parallax="20"></div></div>';
    const transforms = trackTransforms();
    const scope = scopeElement();
    startPointerParallax(scope)();
    const release = holdPointerParallax();
    const stopReopened = startPointerParallax(scope);

    window.dispatchEvent(new MouseEvent("mousemove", { clientX: 0, clientY: 0 }));
    flushFrame();

    expect(transforms.get(scope.firstElementChild!)).toBe("translate(0.4px, 0.4px)");

    stopReopened();
    release();
  });

  it("keeps the active hint while any driver is still moving", () => {
    setMedia({});
    document.body.innerHTML =
      '<div data-parallax="50"></div><div id="scope"><div data-parallax="20"></div></div>';
    trackTransforms();
    const stopPage = startParallax();
    const scope = scopeElement();
    const stopScope = startPointerParallax(scope);

    window.dispatchEvent(new MouseEvent("mousemove", { clientX: 0, clientY: 0 }));
    flushFrame();
    stopScope();
    expect(root.classList.contains("parallax-active")).toBe(true);

    settle();
    expect(root.classList.contains("parallax-active")).toBe(false);

    stopPage();
  });
});
