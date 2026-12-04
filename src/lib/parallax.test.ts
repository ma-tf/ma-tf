// @vitest-environment happy-dom
import { startParallax } from "@lib/parallax";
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
