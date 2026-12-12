// @vitest-environment happy-dom
import { BracketAperture } from "@features/photography/bracket-aperture";
import { SWIPE_REST, type SwipeDrag } from "@features/photography/use-swipe-step";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const SRC = "https://cdn.example/photo.webp";
const NEXT = "https://cdn.example/next.webp";
const PREVIOUS = "https://cdn.example/previous.webp";
const NEIGHBOURS = { previous: PREVIOUS, next: NEXT };
const ALT = "Underground 1";
const STAGE = { width: 1440, height: 700 };
const elementAnimate = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
const matchMedia = window.matchMedia.bind(window);

let host: HTMLDivElement;
let root: Root;
let observed: { target: Element; callback: ResizeObserverCallback }[];

class FakeResizeObserver {
  callback: ResizeObserverCallback;
  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
  }
  observe(target: Element) {
    observed.push({ target, callback: this.callback });
  }
  disconnect() {
    observed = observed.filter(({ callback }) => callback !== this.callback);
  }
}

function resize(width: number, height: number) {
  act(() => {
    for (const { target, callback } of observed) {
      callback(
        [{ target, contentRect: { width, height } } as unknown as ResizeObserverEntry],
        {} as ResizeObserver,
      );
    }
  });
}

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
  vi.useFakeTimers();
  Reflect.deleteProperty(Element.prototype, "animate");
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  setReduced(false);
  observed = [];
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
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

function render(active = true, onClick?: () => void) {
  act(() =>
    root.render(
      <div onClick={onClick}>
        <BracketAperture src={SRC} alt={ALT} active={active} />
      </div>,
    ),
  );
  resize(STAGE.width, STAGE.height);
}

function photo() {
  const image = host.querySelector<HTMLImageElement>("[data-bracket-aperture-image] img");
  if (!image) throw new Error("no photo");
  return image;
}

function load(width: number, height: number) {
  const image = photo();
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
  let elapsed = 0;
  while (phase() !== "whole" && elapsed < limit) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    elapsed += 10;
  }
  return elapsed;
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

  it("shows the whole photo with its alt within 700ms", async () => {
    render();
    load(3000, 2000);

    const elapsed = await untilWhole(1500);

    expect(phase()).toBe("whole");
    expect(elapsed).toBeGreaterThan(500);
    expect(elapsed).toBeLessThan(850);
    expect(host.querySelector(`img[alt="${ALT}"]`)).not.toBeNull();
  });

  it("gives every bracket a drawable svg, since browsers never paint a zero-size one", () => {
    render();
    load(3000, 2000);

    for (const bracket of brackets()) {
      const svg = bracket.ownerSVGElement;
      expect(Number(svg?.getAttribute("width"))).toBeGreaterThan(0);
      expect(Number(svg?.getAttribute("height"))).toBeGreaterThan(0);
    }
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

  it("measures its own box and refits the photo when it resizes", () => {
    render();
    load(3000, 2000);

    const aperture = host.querySelector("[data-bracket-aperture]");
    expect(observed.map(({ target }) => target)).toEqual([aperture]);
    resize(390, 700);
    const image = host.querySelector<HTMLElement>("[data-bracket-aperture-image]");
    expect(image?.style.getPropertyValue("--left")).toBe("24px");
    expect(image?.style.getPropertyValue("--width")).toBe("342px");
  });

  it("stays loading until it has measured itself", () => {
    act(() => root.render(<BracketAperture src={SRC} alt={ALT} active />));
    load(3000, 2000);

    expect(phase()).toBe("loading");
    resize(STAGE.width, STAGE.height);
    expect(phase()).toBe("revealing");
  });

  it("keeps clicks on the photo to itself", () => {
    const onClick = vi.fn();
    render(true, onClick);
    load(3000, 2000);

    act(() => {
      host
        .querySelector("[data-bracket-aperture-image]")
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onClick).not.toHaveBeenCalled();
    act(() => {
      host
        .querySelector("[data-bracket-aperture]")
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("names the photo instead of spinning when it fails to load", () => {
    render();
    act(() => {
      photo().dispatchEvent(new Event("error"));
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

  it("springs a released drag back to the centre, still to the eye within 300ms", async () => {
    render();
    load(3000, 2000);
    await untilWhole(1500);
    drag({ offset: -60, outcome: "follow" });
    await elapse(20);
    expect(offset()).toBe(-60);

    drag(SWIPE_REST);
    await elapse(100);
    expect(offset()).toBeGreaterThan(-60);
    expect(offset()).toBeLessThan(0);
    await elapse(200);
    expect(Math.abs(offset())).toBeLessThan(3);
    await elapse(300);
    expect(offset()).toBe(0);
  });

  it("carries a swiped photo off within 150ms and glides the brackets to the next fit", async () => {
    render();
    load(3000, 2000);
    await untilWhole(1500);
    drag({ offset: -80, outcome: "follow" });
    await elapse(20);

    drag({ offset: -80, outcome: "step" }, NEXT);
    await elapse(100);
    expect(offset()).toBe(-80);
    load(2000, 3000);
    await elapse(75);
    expect(offset()).toBe(0);
    const leaving = host.querySelector("[data-bracket-aperture-leaving]")?.firstElementChild;
    expect(translateX(leaving)).toBeLessThan(-80);
    expect(frameLeft()).toBeLessThan(509);

    await elapse(85);
    expect(host.querySelector("[data-bracket-aperture-leaving]")).toBeNull();
    expect(frameLeft()).toBe(509);
  });

  it("peeks the next photograph in past the frame's right edge on a drag left", async () => {
    render();
    load(3000, 2000);
    await untilWhole(1500);
    drag({ offset: -60, outcome: "follow" });
    await elapse(20);
    expect(neighbour()?.style.getPropertyValue("--left")).toBe("");

    loadNeighbour(2000, 3000);

    const peek = neighbour();
    expect(peek?.querySelector("img")?.getAttribute("src")).toBe(NEXT);
    expect(peek?.parentElement).toBe(host.querySelector("[data-bracket-aperture-drag]"));
    expect(peek?.closest("[data-bracket-aperture-frame]")).toBeNull();
    expect(peek?.style.getPropertyValue("--left")).toBe("1199px");
    expect(peek?.style.getPropertyValue("--width")).toBe("403px");
    expect(offset()).toBe(-60);
    expect(brackets()).toHaveLength(4);
  });

  it("peeks the previous photograph in before the frame's left edge on a drag right", async () => {
    render();
    load(3000, 2000);
    await untilWhole(1500);
    drag({ offset: 60, outcome: "follow" });
    loadNeighbour(3000, 2000);

    expect(neighbour()?.querySelector("img")?.getAttribute("src")).toBe(PREVIOUS);
    expect(neighbour()?.style.getPropertyValue("--left")).toBe("-665px");
  });

  it("fades the neighbour out beside the frame as it springs back, then lets it go", async () => {
    render();
    load(3000, 2000);
    await untilWhole(1500);
    drag({ offset: -60, outcome: "follow" });
    await elapse(200);
    loadNeighbour(2000, 3000);
    await elapse(200);
    expect(neighbourOpacity()).toBe(1);

    drag(SWIPE_REST);
    await elapse(100);
    expect(neighbour()?.style.getPropertyValue("--left")).toBe("1199px");
    expect(offset()).toBeLessThan(0);
    expect(neighbourOpacity()).toBeLessThan(1);
    expect(neighbourOpacity()).toBeGreaterThan(0);

    await elapse(600);
    expect(offset()).toBe(0);
    expect(neighbour()).toBeNull();
  });

  it("swaps the neighbour to the other side as the drag crosses back over", async () => {
    render();
    load(3000, 2000);
    await untilWhole(1500);
    drag({ offset: -60, outcome: "follow" });
    await elapse(20);
    drag({ offset: 0, outcome: "follow" });
    await elapse(20);
    expect(neighbour()).toBeNull();

    drag({ offset: 40, outcome: "follow" });
    await elapse(20);
    expect(neighbour()?.querySelector("img")?.getAttribute("src")).toBe(PREVIOUS);
    drag(SWIPE_REST);
    await elapse(20);
    expect(neighbour()?.querySelector("img")?.getAttribute("src")).toBe(PREVIOUS);
  });

  it("lets go of the neighbour when the photograph changes under a spring-back", async () => {
    render();
    load(3000, 2000);
    await untilWhole(1500);
    drag({ offset: -60, outcome: "follow" });
    await elapse(20);

    drag(SWIPE_REST, NEXT);
    await elapse(20);

    expect(neighbour()).toBeNull();
  });

  it("keeps a neighbour from before a step out of a later spring-back", async () => {
    render();
    load(3000, 2000);
    await untilWhole(1500);
    drag({ offset: -80, outcome: "follow" });
    await elapse(20);
    drag({ offset: -80, outcome: "step" }, NEXT);
    load(2000, 3000);
    await elapse(400);

    drag(SWIPE_REST, NEXT);
    await elapse(20);

    expect(neighbour()).toBeNull();
  });

  it("fades the neighbour out with the carry-off while the next crossfades in at the centre", async () => {
    render();
    load(3000, 2000);
    await untilWhole(1500);
    drag({ offset: -80, outcome: "follow" });
    await elapse(20);
    loadNeighbour(2000, 3000);

    drag({ offset: -80, outcome: "step" }, NEXT);
    expect(neighbour()).toBeNull();
    const leaving = host.querySelector("[data-bracket-aperture-leaving]");
    const peek = leaving?.querySelector<HTMLElement>("[data-bracket-aperture-leaving-neighbour]");
    expect(peek?.querySelector("img")?.getAttribute("src")).toBe(NEXT);
    expect(peek?.style.getPropertyValue("--left")).toBe("1199px");
    load(2000, 3000);
    await elapse(75);
    expect(translateX(leaving?.firstElementChild)).toBeLessThan(-80);
    expect(Number(peek?.querySelector("img")?.style.opacity)).toBeLessThan(1);
    expect(photo().getAttribute("src")).toBe(NEXT);

    await elapse(85);
    expect(host.querySelector("[data-bracket-aperture-leaving]")).toBeNull();
    expect(frameLeft()).toBe(509);
  });

  it("never follows a drag that began while the photo was opening", async () => {
    render();
    load(3000, 2000);
    drag({ offset: 0, outcome: "follow" });
    await untilWhole(1500);

    drag({ offset: -60, outcome: "follow" });
    await elapse(20);
    expect(offset()).toBe(0);
    expect(neighbour()).toBeNull();

    drag(SWIPE_REST);
    drag({ offset: -60, outcome: "follow" });
    await elapse(20);
    expect(offset()).toBe(-60);
  });

  it("still drifts with the pointer after a drag has sprung back", async () => {
    render();
    load(3000, 2000);
    await untilWhole(1500);
    drag({ offset: -60, outcome: "follow" });
    await elapse(20);
    drag(SWIPE_REST);
    await elapse(600);
    const parallax = trackParallax();
    parallax.pointAt(0, 0);

    const frame = host.querySelector("[data-bracket-aperture-frame]");
    expect(parallax.animate.mock.contexts).toContain(frame);
  });

  it("peeks at nothing while the photo opens or under reduced motion", async () => {
    render();
    load(3000, 2000);
    drag({ offset: -60, outcome: "follow" });
    expect(neighbour()).toBeNull();

    act(() => root.unmount());
    root = createRoot(host);
    setReduced(true);
    render();
    load(3000, 2000);
    drag({ offset: -60, outcome: "follow" });
    expect(neighbour()).toBeNull();
  });
});

function neighbour() {
  return host.querySelector<HTMLElement>("[data-bracket-aperture-neighbour]");
}

function neighbourOpacity() {
  return Number(neighbour()?.querySelector("img")?.style.opacity);
}

function loadNeighbour(width: number, height: number) {
  const image = neighbour()?.querySelector("img");
  if (!image) throw new Error("no neighbour");
  Object.defineProperty(image, "naturalWidth", { value: width });
  Object.defineProperty(image, "naturalHeight", { value: height });
  act(() => {
    image.dispatchEvent(new Event("load"));
  });
}

function drag(state: SwipeDrag, src = SRC) {
  act(() =>
    root.render(
      <div>
        <BracketAperture src={src} alt={ALT} active drag={state} neighbours={NEIGHBOURS} />
      </div>,
    ),
  );
}

async function elapse(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function translateX(element: Element | null | undefined) {
  const transform = (element as HTMLElement | null)?.style.transform ?? "";
  return Number.parseFloat(/translateX\((-?[\d.]+)px\)/.exec(transform)?.[1] ?? "0");
}

function offset() {
  return Math.round(translateX(host.querySelector("[data-bracket-aperture-drag]")));
}

function frameLeft() {
  const frame = host.querySelector<HTMLElement>("[data-bracket-aperture-frame]");
  const bracket = frame?.querySelector('[data-bracket-aperture-corner="top-left"]');
  return Number.parseFloat(frame?.style.getPropertyValue("--left") ?? "") + translateX(bracket);
}
