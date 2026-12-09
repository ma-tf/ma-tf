// @vitest-environment happy-dom
import { BracketAperture } from "@features/photography/bracket-aperture";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const SRC = "https://cdn.example/photo.webp";
const ALT = "Underground 1";
const STAGE = { width: 1440, height: 700 };
const elementAnimate = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
const matchMedia = window.matchMedia.bind(window);

let host: HTMLDivElement;
let root: Root;

function setReduced(reduced: boolean) {
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes("reduce") ? reduced : false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }) as unknown as MediaQueryList;
}

beforeEach(() => {
  Reflect.deleteProperty(Element.prototype, "animate");
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  setReduced(false);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLElement.prototype, "animate");
  window.matchMedia = matchMedia;
});

afterAll(() => {
  if (elementAnimate) Object.defineProperty(Element.prototype, "animate", elementAnimate);
});

function trackParallax() {
  const frames: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => frames.push(callback));
  vi.stubGlobal("cancelAnimationFrame", () => {});
  const animate = vi.fn((_keyframes: Keyframe[]) => ({ effect: { setKeyframes: vi.fn() } }));
  HTMLElement.prototype.animate = animate as unknown as HTMLElement["animate"];
  return {
    animate,
    pointAt(x: number, y: number) {
      window.dispatchEvent(new MouseEvent("mousemove", { clientX: x, clientY: y }));
      for (const callback of frames.splice(0)) callback(0);
    },
  };
}

function render(active = true) {
  act(() => root.render(<BracketAperture src={SRC} alt={ALT} stage={STAGE} active={active} />));
}

function probe() {
  const image = host.querySelector<HTMLImageElement>("img[data-bracket-aperture-probe]");
  if (!image) throw new Error("no probe image");
  return image;
}

function load(width: number, height: number) {
  const image = probe();
  Object.defineProperty(image, "naturalWidth", { value: width });
  Object.defineProperty(image, "naturalHeight", { value: height });
  act(() => {
    image.dispatchEvent(new Event("load"));
  });
}

function phase() {
  return host.querySelector("[data-bracket-aperture]")?.getAttribute("data-phase");
}

function brackets() {
  return Array.from(host.querySelectorAll<SVGPathElement>("[data-bracket-aperture-frame] path"));
}

async function untilWhole(limit: number) {
  const start = performance.now();
  while (phase() !== "whole" && performance.now() - start < limit) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
  return performance.now() - start;
}

describe("BracketAperture", () => {
  it("waits for the photo to load before drawing the frame", () => {
    render();

    expect(phase()).toBe("loading");
    expect(brackets()).toHaveLength(0);
    expect(host.querySelector(`img[alt="${ALT}"]`)).toBeNull();
  });

  it("opens the photo behind four brackets once it loads", () => {
    render();
    load(3000, 2000);

    expect(phase()).toBe("revealing");
    expect(brackets()).toHaveLength(4);
    expect(host.querySelector(`img[alt="${ALT}"]`)).toBeNull();
  });

  it("shows the whole photo with its alt within the 700ms ADR 035 allows", async () => {
    render();
    load(3000, 2000);

    const elapsed = await untilWhole(1500);

    expect(phase()).toBe("whole");
    expect(elapsed).toBeGreaterThan(500);
    expect(elapsed).toBeLessThan(850);
    expect(host.querySelector(`img[alt="${ALT}"]`)).not.toBeNull();
  });

  it("shows the whole photo with the brackets in place at once under reduced motion", () => {
    setReduced(true);
    render();
    load(3000, 2000);

    expect(phase()).toBe("whole");
    expect(host.querySelector(`img[alt="${ALT}"]`)).not.toBeNull();
    expect(brackets()).toHaveLength(4);
    for (const bracket of brackets()) expect(bracket.style.opacity).toBe("1");
  });

  it("places the photo and its frame from the fitted rect", () => {
    render();
    load(3000, 2000);

    const image = host.querySelector<HTMLElement>("[data-bracket-aperture-image]");
    const frame = host.querySelector<HTMLElement>("[data-bracket-aperture-frame]");
    expect(image?.style.getPropertyValue("--left")).toBe("267px");
    expect(image?.style.getPropertyValue("--width")).toBe("906px");
    expect(frame?.style.getPropertyValue("--left")).toBe("257px");
    expect(frame?.style.getPropertyValue("--height")).toBe("624px");
  });

  it("names the photo instead of spinning when it fails to load", () => {
    render();
    act(() => {
      probe().dispatchEvent(new Event("error"));
    });

    expect(phase()).toBe("failed");
    expect(host.querySelector(".animate-spin")).toBeNull();
    expect(host.textContent).toContain(ALT);
  });

  it("keeps the frame and photo still to the pointer while the photo opens", () => {
    const parallax = trackParallax();
    render();
    load(3000, 2000);
    parallax.pointAt(0, 0);

    expect(parallax.animate).not.toHaveBeenCalled();
  });

  it("drifts the frame twice as far as the photo once the photo is whole", async () => {
    render();
    load(3000, 2000);
    await untilWhole(1500);
    const parallax = trackParallax();
    parallax.pointAt(0, 0);

    const frame = host.querySelector("[data-bracket-aperture-frame]");
    const image = host.querySelector("[data-bracket-aperture-image]");
    const moves = new Map(
      parallax.animate.mock.contexts.map((element, index) => [
        element,
        parallax.animate.mock.calls[index]?.[0]?.[0],
      ]),
    );
    expect(moves.get(frame)).toEqual({ transform: "translate(0.4px, 0.4px)" });
    expect(moves.get(image)).toEqual({ transform: "translate(0.2px, 0.2px)" });
  });

  it("stops drifting as soon as the dialog closes", async () => {
    render();
    load(3000, 2000);
    await untilWhole(1500);
    render(false);
    const parallax = trackParallax();
    parallax.pointAt(0, 0);

    expect(parallax.animate).not.toHaveBeenCalled();
  });
});
