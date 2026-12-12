// @vitest-environment happy-dom
import type { Photograph } from "@features/photography/photograph";

import { PhotographyGridIsland } from "@features/photography/photography-grid-island";
import { holdPointerParallax, startPointerParallax } from "@lib/parallax";
import { playSfx } from "@lib/sfx";
import { act } from "react";
import { createRoot, hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const release = vi.hoisted(() => vi.fn());

vi.mock("@lib/sfx", () => ({ playSfx: vi.fn() }));
vi.mock("@lib/parallax", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@lib/parallax")>()),
  holdPointerParallax: vi.fn(() => release),
  startPointerParallax: vi.fn(() => () => {}),
}));

const PHOTOGRAPHS: Photograph[] = [
  photograph("Stairwell", 3, 2),
  photograph("Underground 1", 1, 2),
  photograph("Fog", 2, 1),
  photograph("Station", 1, 1),
  photograph("Passage", 3, 1),
];

function photograph(title: string, column: number, order: number): Photograph {
  const base = `https://cdn.example/${title.replaceAll(" ", "_")}`;
  return {
    title,
    camera: "Canon EOS-1V",
    film: "Portra 400",
    src: `${base}.webp`,
    thumbSrc: `${base}_thumb.webp`,
    column,
    order,
  };
}

const matchMedia = window.matchMedia.bind(window);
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

let reducedMotionChanged = new Set<() => void>();

function preferReducedMotion(reduced = true) {
  window.matchMedia = (query: string) =>
    ({
      matches: reduced && query.includes("reduce"),
      media: query,
      addEventListener: (_type: string, listener: () => void) => reducedMotionChanged.add(listener),
      removeEventListener: (_type: string, listener: () => void) =>
        reducedMotionChanged.delete(listener),
    }) as unknown as MediaQueryList;
}

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  observed = [];
  reducedMotionChanged = new Set();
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
  window.matchMedia = matchMedia;
});

function render(photographs = PHOTOGRAPHS) {
  act(() => root.render(<PhotographyGridIsland photographs={photographs} />));
}

function thumbnails() {
  return Array.from(host.querySelectorAll<HTMLImageElement>("button img"));
}

describe("PhotographyGridIsland", () => {
  it("shows the thumbnails column by column, each column in order", () => {
    render();

    expect(thumbnails().map((image) => image.alt)).toEqual([
      "Station",
      "Underground 1",
      "Fog",
      "Passage",
      "Stairwell",
    ]);
    expect(thumbnails()[0]?.getAttribute("src")).toBe("https://cdn.example/Station_thumb.webp");
  });

  it("opens one photography dialog on the photograph whose thumbnail was clicked", async () => {
    render();
    await open("Fog");

    const dialogs = document.querySelectorAll("[role=dialog]");
    expect(dialogs).toHaveLength(1);
    expect(dialog().querySelector("h2")?.textContent).toBe("Fog");
    expect(dialog().textContent?.replaceAll(/\s+/g, " ")).toContain(
      "Shot by the Canon EOS-1V on Portra 400",
    );
    expect(dialog().querySelector("[data-bracket-aperture]")).not.toBeNull();
  });

  it("opens and closes in silence", async () => {
    render();
    await open("Fog");
    await close();

    expect(playSfx).not.toHaveBeenCalled();
  });

  it("holds the page's pointer parallax while open and releases it on close", async () => {
    render();
    await open("Fog");
    expect(holdPointerParallax).toHaveBeenCalledOnce();
    expect(release).not.toHaveBeenCalled();

    await close();
    expect(release).toHaveBeenCalledOnce();
  });

  it("closes on Escape and returns focus to the thumbnail that opened it", async () => {
    render();
    await open("Passage");

    await act(async () => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(document.querySelector("[role=dialog]")).toBeNull();
    expect(document.activeElement).toBe(thumbnail("Passage"));
  });

  it("closes when the visitor clicks outside the photograph but not on the header", async () => {
    render();
    await open("Fog");

    await act(async () => {
      dialog()
        .querySelector("[data-slot=dialog-title]")
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(document.querySelector("[role=dialog]")).not.toBeNull();

    await act(async () => {
      dialog()
        .querySelector("[data-photography-stage]")
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(document.querySelector("[role=dialog]")).toBeNull();
  });

  it("keeps focus trapped in the dialog while it is open", async () => {
    render();
    await open("Fog");

    expect(dialog().contains(document.activeElement)).toBe(true);
  });

  it("steps to the next photograph with →, column by column", async () => {
    render();
    await open("Station");

    await press("ArrowRight");

    expect(title()).toBe("Underground 1");
    expect(counter()).toBe("2 / 5");
  });

  it("steps back to the previous photograph with ←", async () => {
    render();
    await open("Fog");

    await press("ArrowLeft");

    expect(title()).toBe("Underground 1");
    expect(counter()).toBe("2 / 5");
  });

  it("wraps past the last photograph to the first and back again", async () => {
    render();
    await open("Stairwell");
    expect(counter()).toBe("5 / 5");

    await press("ArrowRight");
    expect(title()).toBe("Station");
    expect(counter()).toBe("1 / 5");

    await press("ArrowLeft");
    expect(title()).toBe("Stairwell");
    expect(counter()).toBe("5 / 5");
  });

  it("wraps without assuming how many photographs there are", async () => {
    render(PHOTOGRAPHS.slice(0, 2));
    await open("Underground 1");

    await press("ArrowRight");
    expect(title()).toBe("Stairwell");
    expect(counter()).toBe("2 / 2");

    await press("ArrowRight");
    expect(title()).toBe("Underground 1");
    expect(counter()).toBe("1 / 2");
  });

  it("steps on no other key", async () => {
    render();
    await open("Fog");

    for (const key of ["ArrowUp", "ArrowDown", "Home", "End", "PageDown", " "]) await press(key);

    expect(title()).toBe("Fog");
    expect(counter()).toBe("3 / 5");
  });

  it("updates the camera line on each step", async () => {
    render([
      photograph("Station", 1, 1),
      { ...photograph("Fog", 1, 2), camera: "Pentax 67", film: undefined },
    ]);
    await open("Station");

    await press("ArrowRight");

    expect(
      dialog()
        .querySelector("[data-slot=dialog-description]")
        ?.textContent?.replaceAll(/\s+/g, " ")
        .trim(),
    ).toBe("Shot by the Pentax 67");
  });

  it("announces the title and counter politely on each step", async () => {
    render();
    await open("Fog");

    await press("ArrowRight");

    const region = dialog().querySelector("[aria-live=polite]");
    expect(region?.textContent).toContain("Passage");
    expect(region?.textContent).toContain("4 / 5");
  });

  it("steps with labelled previous and next buttons without closing", async () => {
    render();
    await open("Fog");

    await clickButton("Next photograph");
    expect(document.querySelector("[role=dialog]")).not.toBeNull();
    expect(title()).toBe("Passage");

    await clickButton("Previous photograph");
    await clickButton("Previous photograph");
    expect(document.querySelector("[role=dialog]")).not.toBeNull();
    expect(title()).toBe("Underground 1");
  });

  it("puts the previous and next buttons in the tab order", async () => {
    render();
    await open("Fog");

    for (const label of ["Previous photograph", "Next photograph"]) {
      const control = button(label);
      expect(control.tabIndex).toBe(0);
      expect(control.disabled).toBe(false);
    }
  });

  it("shows each photograph it steps to, with its alt text, fitted to its own shape", async () => {
    preferReducedMotion();
    render();
    await open("Fog");
    show(3000, 2000);
    expect(photo()).toMatchObject({ src: "https://cdn.example/Fog.webp", alt: "Fog" });
    const landscape = fittedWidth();

    await press("ArrowRight");
    show(2000, 3000);

    expect(photo()).toMatchObject({ src: "https://cdn.example/Passage.webp", alt: "Passage" });
    expect(fittedWidth()).toBeLessThan(landscape);
  });

  it("steps in silence", async () => {
    render();
    await open("Fog");

    await press("ArrowRight");
    await clickButton("Previous photograph");

    expect(playSfx).not.toHaveBeenCalled();
  });

  it("holds the page's parallax across steps and leaves the URL alone", async () => {
    const url = location.href;
    render();
    await open("Fog");

    await press("ArrowRight");
    await clickButton("Next photograph");

    expect(holdPointerParallax).toHaveBeenCalledOnce();
    expect(release).not.toHaveBeenCalled();
    expect(location.href).toBe(url);
  });

  it("drives the dialog's own pointer parallax on the photograph it steps to", async () => {
    preferReducedMotion();
    render();
    await open("Fog");
    show(3000, 2000);

    await press("ArrowRight");
    show(2000, 3000);

    const aperture = dialog().querySelector("[data-bracket-aperture]");
    expect(vi.mocked(startPointerParallax).mock.lastCall?.[0]).toBe(aperture);
  });

  it("preloads nothing full-size until a photograph is opened", () => {
    render();

    expect(preloaded()).toEqual([]);
  });

  it("preloads the full-size photographs either side of the one opened", async () => {
    render();
    await open("Fog");

    expect(preloaded()).toEqual([
      "https://cdn.example/Passage.webp",
      "https://cdn.example/Underground_1.webp",
    ]);
  });

  it("moves the preloaded neighbours with each step, across the wrap", async () => {
    render();
    await open("Passage");

    await press("ArrowRight");
    expect(preloaded()).toEqual([
      "https://cdn.example/Passage.webp",
      "https://cdn.example/Station.webp",
    ]);

    await press("ArrowRight");
    expect(preloaded()).toEqual([
      "https://cdn.example/Stairwell.webp",
      "https://cdn.example/Underground_1.webp",
    ]);
  });

  it("preloads the one other photograph once when there are only two", async () => {
    render([photograph("Fog", 1, 1), photograph("Station", 1, 2)]);
    await open("Fog");

    expect(preloaded()).toEqual(["https://cdn.example/Station.webp"]);
  });

  it("returns focus on close to the thumbnail of the photograph shown last, in view", async () => {
    const scrolled = vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(() => {});
    render();
    await open("Fog");

    await press("ArrowRight");
    await press("ArrowRight");
    await close();

    expect(document.activeElement).toBe(thumbnail("Stairwell"));
    expect(scrolled.mock.contexts.at(-1)).toBe(thumbnail("Stairwell"));
  });

  it("hydrates over tiles the fold has already placed, keeping their place", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const server = document.createElement("div");
    server.innerHTML = renderToString(<PhotographyGridIsland photographs={PHOTOGRAPHS} />);
    const tiles = Array.from(server.querySelectorAll<HTMLElement>('[data-fold=""]'));
    for (const [index, tile] of tiles.entries()) tile.dataset.fold = index < 2 ? "above" : "below";
    document.body.append(server);

    const hydrated = await act(async () =>
      hydrateRoot(server, <PhotographyGridIsland photographs={PHOTOGRAPHS} />),
    );

    expect(tiles).toHaveLength(PHOTOGRAPHS.length);
    expect(tiles.map((tile) => tile.dataset.fold)).toEqual([
      "above",
      "above",
      "below",
      "below",
      "below",
    ]);
    expect(errors).not.toHaveBeenCalled();
    act(() => hydrated.unmount());
    server.remove();
  });
});

describe("PhotographyGridIsland swipe", () => {
  it("steps forward on a swipe left and back on a swipe right", async () => {
    render();
    await open("Fog");

    await swipe({ dx: -80 });
    expect(title()).toBe("Passage");
    expect(counter()).toBe("4 / 5");

    await swipe({ dx: 80 });
    await swipe({ dx: 80 });
    expect(title()).toBe("Underground 1");
    expect(counter()).toBe("2 / 5");
  });

  it("wraps at both ends on a swipe as the keys do", async () => {
    render();
    await open("Stairwell");

    await swipe({ dx: -80 });
    expect(title()).toBe("Station");
    expect(counter()).toBe("1 / 5");

    await swipe({ dx: 80 });
    expect(title()).toBe("Stairwell");
    expect(counter()).toBe("5 / 5");
  });

  it("does not step on a mostly vertical drag", async () => {
    render();
    await open("Fog");

    await swipe({ dx: -60, dy: 90 });

    expect(title()).toBe("Fog");
  });

  it("does not step on a slow short drag, but does on a fast short flick", async () => {
    render();
    await open("Fog");

    await swipe({ dx: -35, duration: 600 });
    expect(title()).toBe("Fog");

    await swipe({ dx: -35, duration: 60 });
    expect(title()).toBe("Passage");
  });

  it("steps on a short drag that hesitates and then flicks", async () => {
    render();
    await open("Fog");

    await act(async () => {
      touch("pointerdown", stage(), 400);
      for (const clientX of [395, 390, 385, 380]) {
        await vi.advanceTimersByTimeAsync(150);
        touch("pointermove", stage(), clientX);
      }
      for (const clientX of [372, 364, 356]) {
        await vi.advanceTimersByTimeAsync(20);
        touch("pointermove", stage(), clientX);
      }
      touch("pointerup", stage(), 356);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(title()).toBe("Passage");
  });

  it("does not step on a two-finger gesture", async () => {
    render();
    await open("Fog");

    await act(async () => {
      touch("pointerdown", stage(), 400);
      touch("pointerdown", stage(), 500, { pointerId: 2, isPrimary: false });
      await vi.advanceTimersByTimeAsync(100);
      touch("pointerup", stage(), 600, { pointerId: 2 });
      touch("pointerup", stage(), 300);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(title()).toBe("Fog");
  });

  it("does not step on a swipe while a second finger rests on the header", async () => {
    render();
    await open("Fog");

    await act(async () => {
      touch("pointerdown", stage(), 400);
      touch("pointerdown", titleElement(), 0, { pointerId: 2, isPrimary: false });
      await vi.advanceTimersByTimeAsync(100);
      touch("pointerup", stage(), 300);
      touch("pointerup", titleElement(), 0, { pointerId: 2 });
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(title()).toBe("Fog");
  });

  it("leaves a swipe to the browser once the visitor has pinch-zoomed", async () => {
    const viewport = Object.assign(new EventTarget(), { scale: 1 });
    vi.stubGlobal("visualViewport", viewport);
    render();
    await open("Fog");

    act(() => {
      viewport.scale = 2;
      viewport.dispatchEvent(new Event("resize"));
    });
    await swipe({ dx: -80 });
    expect(title()).toBe("Fog");

    act(() => {
      viewport.scale = 1;
      viewport.dispatchEvent(new Event("resize"));
    });
    await swipe({ dx: -80 });
    expect(title()).toBe("Passage");
  });

  it("steps on a pen swipe but not on a mouse drag", async () => {
    render();
    await open("Fog");

    await swipe({ dx: -80, pointerType: "mouse", click: false });
    expect(title()).toBe("Fog");

    await swipe({ dx: -80, pointerType: "pen" });
    expect(title()).toBe("Passage");
  });

  it("still closes on a tap, but never on a swipe", async () => {
    render();
    await open("Fog");

    await swipe({ dx: -80 });
    expect(document.querySelector("[role=dialog]")).not.toBeNull();

    await swipe({ dx: 0 });
    expect(document.querySelector("[role=dialog]")).toBeNull();
  });

  it("does not step on a swipe across the header or a step button", async () => {
    render();
    await open("Fog");

    await swipe({ dx: -80, target: titleElement() });
    await swipe({ dx: -80, target: button("Next photograph"), click: false });

    expect(title()).toBe("Fog");
  });

  it("announces each swipe step and focuses the last-shown thumbnail on close", async () => {
    render();
    await open("Fog");

    await swipe({ dx: -80 });
    await swipe({ dx: -80 });
    const region = dialog().querySelector("[aria-live=polite]");
    expect(region?.textContent).toContain("Stairwell");
    expect(region?.textContent).toContain("5 / 5");

    await close();
    expect(document.activeElement).toBe(thumbnail("Stairwell"));
  });

  it("still steps on a swipe after a finger the browser never released", async () => {
    render();
    await open("Fog");

    await act(async () => {
      touch("pointerdown", stage(), 400, { pointerId: 7 });
      await vi.advanceTimersByTimeAsync(100);
    });
    await swipe({ dx: -80 });

    expect(title()).toBe("Passage");
  });

  it("steps on a later activation of a step button after a swipe that fired no click", async () => {
    render();
    await open("Fog");

    await swipe({ dx: -80, click: false });
    expect(title()).toBe("Passage");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
      activate("Next photograph");
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(title()).toBe("Stairwell");
  });

  it("stays open when a swipe's click lags behind the lift", async () => {
    render();
    await open("Fog");

    await act(async () => {
      touch("pointerdown", stage(), 400);
      await vi.advanceTimersByTimeAsync(200);
      touch("pointermove", stage(), 380);
      touch("pointerup", stage(), 380);
      await vi.advanceTimersByTimeAsync(50);
      stage().dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(document.querySelector("[role=dialog]")).not.toBeNull();
  });

  it("does not take a cancelled touch for a drag", async () => {
    render();
    await open("Fog");

    await act(async () => {
      touch("pointerdown", stage(), 400);
      touch("pointercancel", stage(), 0);
      activate("Next photograph");
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(title()).toBe("Passage");
  });

  it("does not step on a short drag one way flicked back the other", async () => {
    render();
    await open("Fog");

    await act(async () => {
      touch("pointerdown", stage(), 400);
      for (const clientX of [370, 340]) {
        await vi.advanceTimersByTimeAsync(300);
        touch("pointermove", stage(), clientX);
      }
      for (const clientX of [352, 365]) {
        await vi.advanceTimersByTimeAsync(20);
        touch("pointermove", stage(), clientX);
      }
      touch("pointerup", stage(), 365);
      await vi.advanceTimersByTimeAsync(100);
    });

    expect(title()).toBe("Fog");
  });
});

type SwipeInit = {
  dx: number;
  dy?: number;
  duration?: number;
  pointerType?: string;
  target?: Element;
  click?: boolean;
};

function pointer(type: string, target: Element, init: PointerEventInit) {
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, isPrimary: true, ...init }));
}

function touch(type: string, target: Element, clientX: number, init: PointerEventInit = {}) {
  pointer(type, target, { pointerId: 1, pointerType: "touch", clientX, ...init });
}

async function swipe({
  dx,
  dy = 0,
  duration = 120,
  pointerType = "touch",
  target = stage(),
  click = true,
}: SwipeInit) {
  const pointerId = 1;
  const start = { clientX: 400, clientY: 300 };
  await act(async () => {
    pointer("pointerdown", target, { pointerId, pointerType, ...start });
    for (const fraction of [0.25, 0.5, 0.75, 1]) {
      await vi.advanceTimersByTimeAsync(duration / 4);
      pointer("pointermove", target, {
        pointerId,
        pointerType,
        clientX: start.clientX + dx * fraction,
        clientY: start.clientY + dy * fraction,
      });
    }
    const end = { clientX: start.clientX + dx, clientY: start.clientY + dy };
    pointer("pointerup", target, { pointerId, pointerType, ...end });
    if (click) target.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1, ...end }));
    await vi.advanceTimersByTimeAsync(500);
  });
}

function titleElement() {
  const element = dialog().querySelector("[data-slot=dialog-title]");
  if (!element) throw new Error("no title");
  return element;
}

function stage() {
  const element = dialog().querySelector("[data-photography-stage]");
  if (!element) throw new Error("no stage");
  return element;
}

function show(width: number, height: number) {
  act(() => {
    for (const { target, callback } of observed) {
      callback(
        [{ target, contentRect: { width: 1440, height: 700 } } as unknown as ResizeObserverEntry],
        {} as ResizeObserver,
      );
    }
  });
  const image = dialog().querySelector<HTMLImageElement>("[data-bracket-aperture-image] img");
  if (!image) throw new Error("no photograph");
  Object.defineProperty(image, "naturalWidth", { value: width });
  Object.defineProperty(image, "naturalHeight", { value: height });
  act(() => {
    image.dispatchEvent(new Event("load"));
  });
}

function photo() {
  const image = dialog().querySelector<HTMLImageElement>("[data-bracket-aperture-image] img");
  if (!image) throw new Error("no photograph");
  return { src: image.getAttribute("src"), alt: image.alt };
}

function fittedWidth() {
  const placed = dialog().querySelector<HTMLElement>("[data-bracket-aperture-image]");
  return Number.parseFloat(placed?.style.getPropertyValue("--width") ?? "");
}

function button(label: string) {
  const control = Array.from(dialog().querySelectorAll("button")).find(
    (candidate) => candidate.textContent === label || candidate.ariaLabel === label,
  );
  if (!control) throw new Error(`no button ${label}`);
  return control;
}

function activate(label: string) {
  button(label).dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
}

async function clickButton(label: string) {
  await act(async () => {
    button(label).click();
    await vi.advanceTimersByTimeAsync(100);
  });
}

async function press(key: string) {
  await act(async () => {
    document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
    await vi.advanceTimersByTimeAsync(100);
  });
}

function title() {
  return titleElement().textContent;
}

function counter() {
  return dialog().querySelector("[data-photography-counter]")?.textContent;
}

async function close() {
  await act(async () => {
    Array.from(dialog().querySelectorAll("button"))
      .find((button) => button.textContent === "Close")
      ?.click();
    await vi.advanceTimersByTimeAsync(500);
  });
}

function thumbnail(title: string) {
  const button = thumbnails()
    .find((image) => image.alt === title)
    ?.closest("button");
  if (!button) throw new Error(`no thumbnail ${title}`);
  return button;
}

async function open(title: string) {
  await act(async () => {
    thumbnail(title).click();
    await vi.advanceTimersByTimeAsync(100);
  });
}

function dialog() {
  const element = document.querySelector<HTMLElement>("[role=dialog]");
  if (!element) throw new Error("no dialog");
  return element;
}

describe("PhotographyGridIsland step crossfade", () => {
  const elementAnimate = Object.getOwnPropertyDescriptor(Element.prototype, "animate");

  beforeEach(() => {
    Reflect.deleteProperty(Element.prototype, "animate");
  });

  afterEach(() => {
    if (elementAnimate) Object.defineProperty(Element.prototype, "animate", elementAnimate);
  });

  it("plays the bracket aperture on opening", async () => {
    render();
    await open("Fog");
    show(3000, 2000);

    expect(phase()).toBe("revealing");
    expect(await untilWhole(1500)).toBeGreaterThan(500);
  });

  it("keeps the brackets in place on a step instead of replaying the aperture", async () => {
    render();
    await open("Fog");
    show(3000, 2000);
    await untilWhole(1500);
    const frame = dialog().querySelector("[data-bracket-aperture-frame]");

    await press("ArrowRight");
    expect(phase()).toBe("whole");
    show(2000, 3000);

    expect(phase()).toBe("whole");
    expect(dialog().querySelector("[data-bracket-aperture-frame]")).toBe(frame);
    for (const bracket of dialog().querySelectorAll<SVGPathElement>(
      "[data-bracket-aperture-frame] path",
    ))
      expect(bracket.style.opacity).toBe("1");
  });

  it.each([
    ["key", () => press("ArrowRight")],
    ["swipe", () => swipe({ dx: -80 })],
  ])("crossfades a %s step to the next photograph within 150ms, in silence", async (_, step) => {
    render();
    await open("Fog");
    show(3000, 2000);
    await untilWhole(1500);

    await step();
    show(2000, 3000);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    const [incoming, outgoing] = photographs();
    expect(incoming?.getAttribute("src")).toBe("https://cdn.example/Passage.webp");
    expect(outgoing?.getAttribute("src")).toBe("https://cdn.example/Fog.webp");
    expect(Number(incoming?.style.opacity)).toBeLessThan(1);
    expect(Number(outgoing?.style.opacity)).toBeGreaterThan(0);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(110);
    });
    expect(photographs().map((image) => image.getAttribute("src"))).toEqual([
      "https://cdn.example/Passage.webp",
    ]);
    expect(photographs()[0]?.style.opacity).toBe("1");
    expect(playSfx).not.toHaveBeenCalled();
  });

  it.each([
    ["key", () => press("ArrowRight")],
    ["swipe", () => swipe({ dx: -80 })],
  ])("swaps the photograph instantly on a %s step under reduced motion", async (_, step) => {
    preferReducedMotion();
    render();
    await open("Fog");
    show(3000, 2000);

    await step();
    show(2000, 3000);

    expect(photographs().map((image) => image.getAttribute("src"))).toEqual([
      "https://cdn.example/Passage.webp",
    ]);
    expect(photographs()[0]?.style.opacity).not.toMatch(/^0/);
  });

  it("lets go of the previous photograph once a reduced-motion step has swapped it", async () => {
    preferReducedMotion();
    render();
    await open("Fog");
    show(3000, 2000);

    await press("ArrowRight");
    show(2000, 3000);
    act(() => {
      for (const listener of reducedMotionChanged) listener();
    });

    expect(photographs().map((image) => image.getAttribute("src"))).toEqual([
      "https://cdn.example/Passage.webp",
    ]);
  });

  it("does not play the aperture on a step taken before the first photograph has loaded", async () => {
    render();
    await open("Fog");

    await press("ArrowRight");
    show(2000, 3000);

    expect(phase()).toBe("whole");
    for (const bracket of dialog().querySelectorAll<SVGPathElement>(
      "[data-bracket-aperture-frame] path",
    ))
      expect(bracket.style.opacity).toBe("1");
  });

  it("does not play the aperture on a step away from a photograph that failed to load", async () => {
    render();
    await open("Fog");
    fail();

    await press("ArrowRight");
    show(2000, 3000);

    expect(phase()).toBe("whole");
  });

  it("never holds a photograph from before a failed one on the next step", async () => {
    render();
    await open("Fog");
    show(3000, 2000);
    await untilWhole(1500);

    await press("ArrowRight");
    fail();
    await press("ArrowRight");

    expect(photographs().map((image) => image.getAttribute("src"))).toEqual([
      "https://cdn.example/Stairwell.webp",
    ]);
  });

  it("glides the brackets to the next photograph's fit alongside the crossfade", async () => {
    render();
    await open("Fog");
    show(3000, 2000);
    await untilWhole(1500);
    expect(frameWidth()).toBe(926);

    await press("ArrowRight");
    show(2000, 3000);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(frameWidth()).toBeGreaterThan(423);
    expect(frameWidth()).toBeLessThan(926);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(110);
    });
    expect(frameWidth()).toBe(423);
  });

  it("moves the brackets to the next photograph's fit at once under reduced motion", async () => {
    preferReducedMotion();
    render();
    await open("Fog");
    show(3000, 2000);

    await press("ArrowRight");
    show(2000, 3000);

    expect(frameWidth()).toBe(423);
  });
});

describe("PhotographyGridIsland swipe follow", () => {
  const elementAnimate = Object.getOwnPropertyDescriptor(Element.prototype, "animate");

  beforeEach(() => {
    Reflect.deleteProperty(Element.prototype, "animate");
  });

  afterEach(() => {
    if (elementAnimate) Object.defineProperty(Element.prototype, "animate", elementAnimate);
  });

  async function openWhole(title = "Fog") {
    render();
    await open(title);
    show(3000, 2000);
    await untilWhole(1500);
  }

  it("moves the photograph and its brackets with a touch drag, one to one and only sideways", async () => {
    await openWhole();

    await drag(-40, { dy: 25 });

    expect(offset()).toBe(-40);
    expect(layer().style.transform).not.toMatch(/translateY/);
    expect(layer().querySelector("[data-bracket-aperture-frame]")).not.toBeNull();
    expect(layer().querySelector("[data-bracket-aperture-image]")).not.toBeNull();
    await drag(30, { from: -40 });
    expect(offset()).toBe(30);
  });

  it.each([
    ["a slow short drag", { dx: -35, duration: 600 }],
    ["a mostly vertical drag", { dx: -60, dy: 90 }],
  ])("springs back to the centre after %s, without stepping", async (_, init) => {
    await openWhole();

    await swipe(init);

    expect(offset()).toBe(0);
    expect(title()).toBe("Fog");
  });

  it("springs back when the browser takes the drag for scrolling", async () => {
    await openWhole();
    await drag(-60);

    await act(async () => {
      touch("pointercancel", stage(), 340);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(offset()).toBeLessThan(0);
    expect(offset()).toBeGreaterThan(-60);
    await settle();

    expect(offset()).toBe(0);
    expect(title()).toBe("Fog");
  });

  it("springs back and does not step when a second finger lands mid-swipe", async () => {
    await openWhole();
    await drag(-60);

    await act(async () => {
      touch("pointerdown", stage(), 500, { pointerId: 2, isPrimary: false });
      touch("pointermove", stage(), 300);
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(offset()).toBe(0);
    await lift(-100);

    expect(offset()).toBe(0);
    expect(title()).toBe("Fog");
  });

  it("follows a pen but not a mouse", async () => {
    await openWhole();

    await drag(-40, { pointerType: "mouse" });
    expect(offset()).toBe(0);
    await lift(-40, { pointerType: "mouse" });

    await drag(-40, { pointerType: "pen" });
    expect(offset()).toBe(-40);
  });

  it("stays still on a drag from a step button or the header", async () => {
    await openWhole();

    await drag(-40, { target: button("Next photograph") });
    expect(offset()).toBe(0);
    await lift(-40, { target: button("Next photograph") });

    await drag(-40, { target: titleElement() });
    expect(offset()).toBe(0);
  });

  it("stays still while the page is pinch-zoomed", async () => {
    const viewport = Object.assign(new EventTarget(), { scale: 1 });
    vi.stubGlobal("visualViewport", viewport);
    await openWhole();
    act(() => {
      viewport.scale = 2;
      viewport.dispatchEvent(new Event("resize"));
    });

    await drag(-40);

    expect(offset()).toBe(0);
  });

  it("stays still while the bracket aperture is still opening", async () => {
    render();
    await open("Fog");
    show(3000, 2000);

    await drag(-40);

    expect(phase()).toBe("revealing");
    expect(offset()).toBe(0);
  });

  it("stays still and swaps at once under reduced motion", async () => {
    preferReducedMotion();
    await openWhole();

    await drag(-40);
    expect(offset()).toBe(0);
    await lift(-80);
    show(2000, 3000);

    expect(offset()).toBe(0);
    expect(photographs().map((image) => image.getAttribute("src"))).toEqual([
      "https://cdn.example/Passage.webp",
    ]);
  });

  it("holds a swiped photograph where it was let go until the next is fitted", async () => {
    await openWhole();

    await swipe({ dx: -80 });

    expect(title()).toBe("Passage");
    expect(offset()).toBe(-80);
    expect(frameWidth()).toBe(926);
  });

  it("carries the swiped photograph off the way it was thrown as the next crossfades in", async () => {
    await openWhole();
    await swipe({ dx: -80 });
    show(2000, 3000);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });

    expect(offset()).toBe(0);
    expect(carried()).toBeLessThan(-80);
    expect(frameWidth()).toBeGreaterThan(423);
    expect(frameWidth()).toBeLessThan(926);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(110);
    });
    expect(photographs().map((image) => image.getAttribute("src"))).toEqual([
      "https://cdn.example/Passage.webp",
    ]);
    expect(frameWidth()).toBe(423);
    const frame = dialog().querySelector<HTMLElement>("[data-bracket-aperture-frame]");
    const corner = frame?.querySelector('[data-bracket-aperture-corner="top-left"]');
    expect(frame?.style.getPropertyValue("--left")).toBe("509px");
    expect(translateX(corner)).toBe(0);
  });

  it("cuts a carry-off short when a second swipe starts", async () => {
    await openWhole();
    await swipe({ dx: -80 });
    show(2000, 3000);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30);
    });

    await drag(-30);

    expect(photographs().map((image) => image.getAttribute("src"))).toEqual([
      "https://cdn.example/Passage.webp",
    ]);
    expect(offset()).toBe(-30);
    await lift(-80);
    expect(title()).toBe("Stairwell");
  });

  it("carries nothing off on a key step after a swipe", async () => {
    await openWhole();
    await swipe({ dx: -80 });
    show(2000, 3000);
    await settle();

    await press("ArrowRight");
    expect(offset()).toBe(0);
    show(3000, 2000);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });

    expect(carried()).toBe(0);
  });

  it("never nudges the photograph sideways on a drag that sets off vertically", async () => {
    await openWhole();

    await drag(-10, { dy: 30 });
    await drag(-60, { dy: 40, from: -10 });

    expect(offset()).toBe(0);
    expect(peeking()).toEqual([]);
  });

  it("follows only once a drag has left the tap slop sideways", async () => {
    await openWhole();

    await drag(-10);
    expect(offset()).toBe(0);
    await drag(-30, { dy: 20, from: -10 });
    expect(offset()).toBe(-30);
    await drag(-40, { dy: 60, from: -30 });
    expect(offset()).toBe(-40);
  });

  it("never follows a drag that began while the bracket aperture was opening", async () => {
    render();
    await open("Fog");
    show(3000, 2000);
    await act(async () => {
      touch("pointerdown", stage(), DRAG_START.clientX, { clientY: DRAG_START.clientY });
    });
    await untilWhole(1500);

    await drag(-40, { from: 0 });

    expect(offset()).toBe(0);
    expect(peeking()).toEqual([]);
  });

  it("peeks the photograph it is dragged towards in beside the frame, and only that one", async () => {
    await openWhole();

    await drag(-40);
    expect(peeking()).toEqual(["https://cdn.example/Passage.webp"]);
    await drag(40, { from: -40 });
    expect(peeking()).toEqual(["https://cdn.example/Underground_1.webp"]);

    await lift(10);
    await settle();
    expect(peeking()).toEqual([]);
  });

  it("peeks at nothing for a mouse, a step button, a zoomed page or reduced motion", async () => {
    const viewport = Object.assign(new EventTarget(), { scale: 1 });
    vi.stubGlobal("visualViewport", viewport);
    await openWhole();

    await drag(-40, { pointerType: "mouse" });
    expect(peeking()).toEqual([]);
    await lift(-40, { pointerType: "mouse" });
    await drag(-40, { target: button("Next photograph") });
    expect(peeking()).toEqual([]);
    await lift(-40, { target: button("Next photograph") });
    act(() => {
      viewport.scale = 2;
      viewport.dispatchEvent(new Event("resize"));
    });
    await drag(-40);
    expect(peeking()).toEqual([]);
  });

  it("peeks at nothing under reduced motion", async () => {
    preferReducedMotion();
    await openWhole();

    await drag(-40);

    expect(peeking()).toEqual([]);
  });

  it("still closes on a tap and returns focus to the last-shown thumbnail after a swipe", async () => {
    await openWhole();
    await swipe({ dx: -80 });
    show(2000, 3000);
    await settle();
    const region = dialog().querySelector("[aria-live=polite]");
    expect(region?.textContent).toContain("Passage");

    await swipe({ dx: 0 });

    expect(document.querySelector("[role=dialog]")).toBeNull();
    expect(document.activeElement).toBe(thumbnail("Passage"));
  });
});

type DragInit = { dy?: number; from?: number; pointerType?: string; target?: Element };

const DRAG_START = { clientX: 400, clientY: 300 };

async function drag(
  dx: number,
  { dy = 0, from, pointerType = "touch", target = stage() }: DragInit = {},
) {
  await act(async () => {
    if (from === undefined)
      pointer("pointerdown", target, { pointerId: 1, pointerType, ...DRAG_START });
    await vi.advanceTimersByTimeAsync(20);
    pointer("pointermove", target, {
      pointerId: 1,
      pointerType,
      clientX: DRAG_START.clientX + dx,
      clientY: DRAG_START.clientY + dy,
    });
    await vi.advanceTimersByTimeAsync(20);
  });
}

async function lift(dx: number, { pointerType = "touch", target = stage() }: DragInit = {}) {
  await act(async () => {
    pointer("pointerup", target, {
      pointerId: 1,
      pointerType,
      clientX: DRAG_START.clientX + dx,
      clientY: DRAG_START.clientY,
    });
    await vi.advanceTimersByTimeAsync(20);
  });
}

async function settle() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
  });
}

function translateX(element: Element | null | undefined) {
  const transform = (element as HTMLElement | null)?.style.transform ?? "";
  const match = /translateX\((-?[\d.]+)px\)/.exec(transform);
  return Number.parseFloat(match?.[1] ?? "0");
}

function layer() {
  const element = dialog().querySelector<HTMLElement>("[data-bracket-aperture-drag]");
  if (!element) throw new Error("no drag layer");
  return element;
}

function offset() {
  return Math.round(translateX(layer()));
}

function carried() {
  return Math.round(
    translateX(dialog().querySelector("[data-bracket-aperture-leaving]")?.firstElementChild),
  );
}

function fail() {
  const image = dialog().querySelector<HTMLImageElement>("[data-bracket-aperture-image] img");
  if (!image) throw new Error("no photograph");
  act(() => {
    image.dispatchEvent(new Event("error"));
  });
}

function frameWidth() {
  const frame = dialog().querySelector<HTMLElement>("[data-bracket-aperture-frame]");
  const shift = (corner: string) => {
    const bracket = frame?.querySelector<HTMLElement>(`[data-bracket-aperture-corner="${corner}"]`);
    if (!bracket) throw new Error(`no ${corner} bracket`);
    const translate = /translateX\((-?[\d.]+)px\)/.exec(bracket.style.transform);
    return Number.parseFloat(translate?.[1] ?? "0");
  };
  return (
    Number.parseFloat(frame?.style.getPropertyValue("--width") ?? "") +
    shift("top-right") -
    shift("top-left")
  );
}

function photographs() {
  return Array.from(
    dialog().querySelectorAll<HTMLImageElement>("[data-bracket-aperture-image] img"),
  );
}

function peeking() {
  return Array.from(
    dialog().querySelectorAll<HTMLImageElement>("[data-bracket-aperture-neighbour] img"),
  ).map((image) => image.getAttribute("src"));
}

function phase() {
  return dialog().querySelector("[data-bracket-aperture]")?.getAttribute("data-phase");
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

function preloaded() {
  return Array.from(document.querySelectorAll<HTMLLinkElement>("link[rel=preload][as=image]"))
    .map((link) => link.getAttribute("href"))
    .toSorted((left, right) => (left ?? "").localeCompare(right ?? ""));
}
