// @vitest-environment happy-dom
import type { Photograph } from "@features/photography/photograph";

import { PhotographyGridIsland } from "@features/photography/photography-grid-island";
import { holdPointerParallax, startPointerParallax } from "@lib/parallax";
import { playSfx } from "@lib/sfx";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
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

function preferReducedMotion() {
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes("reduce"),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }) as unknown as MediaQueryList;
}

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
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

  it("plays the open sound on opening and the close sound on closing", async () => {
    render();
    await open("Fog");
    expect(playSfx).toHaveBeenCalledOnce();

    await close();
    expect(playSfx).toHaveBeenCalledTimes(2);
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

  it("steps in silence, keeping the open and close sounds", async () => {
    render();
    await open("Fog");

    await press("ArrowRight");
    await clickButton("Previous photograph");
    expect(playSfx).toHaveBeenCalledOnce();

    await close();
    expect(playSfx).toHaveBeenCalledTimes(2);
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
});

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
  return dialog().querySelector("[data-slot=dialog-title]")?.textContent;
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
