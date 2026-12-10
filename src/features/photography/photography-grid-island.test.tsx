// @vitest-environment happy-dom
import type { Photograph } from "@features/photography/photograph";

import { PhotographyGridIsland } from "@features/photography/photography-grid-island";
import { holdPointerParallax } from "@lib/parallax";
import { playSfx } from "@lib/sfx";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const release = vi.hoisted(() => vi.fn());

vi.mock("@lib/sfx", () => ({ playSfx: vi.fn() }));
vi.mock("@lib/parallax", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@lib/parallax")>()),
  holdPointerParallax: vi.fn(() => release),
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

class FakeResizeObserver {
  observe() {}
  disconnect() {}
}

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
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
});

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
