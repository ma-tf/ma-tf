// @vitest-environment happy-dom
import { positionAt, project } from "@features/cursors/anchors";
import { VIEWPORT_ANCHOR } from "@features/cursors/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

type Box = { left: number; top: number; width: number; height: number };

function place(element: Element, { left, top, width, height }: Box) {
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue({
    left,
    top,
    width,
    height,
    x: left,
    y: top,
    right: left + width,
    bottom: top + height,
    toJSON: () => ({}),
  });
}

function viewport(width: number, height: number) {
  vi.stubGlobal("innerWidth", width);
  vi.stubGlobal("innerHeight", height);
}

let heading: HTMLElement;
let paragraph: HTMLElement;
let word: HTMLElement;
let loose: HTMLElement;

beforeEach(() => {
  document.body.innerHTML = `
    <main>
      <h1 data-cursor-anchor>Title</h1>
      <p data-cursor-anchor>Some <em>prose</em></p>
      <div>Unanchored</div>
    </main>`;
  [heading, paragraph] = [...document.querySelectorAll<HTMLElement>("[data-cursor-anchor]")] as [
    HTMLElement,
    HTMLElement,
  ];
  word = document.querySelector("em") as HTMLElement;
  loose = document.querySelector("div") as HTMLElement;
  viewport(1440, 900);
  place(heading, { left: 100, top: 50, width: 800, height: 100 });
  place(paragraph, { left: 100, top: 200, width: 800, height: 400 });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function hit(element: Element | null) {
  document.elementFromPoint = vi.fn(() => element);
}

describe("positionAt", () => {
  it("measures a point as the index of the nearest cursor anchor and a fraction of its box", () => {
    hit(word);
    expect(positionAt(300, 300)).toEqual({ anchor: 1, x: 0.25, y: 0.25 });
  });

  it("counts only data-cursor-anchor elements, not ids or other landmarks", () => {
    loose.id = "landmark";
    hit(loose);
    expect(positionAt(720, 450).anchor).toBe(VIEWPORT_ANCHOR);
  });

  it("falls back to viewport fractions off any anchor or on a box with no size", () => {
    hit(loose);
    expect(positionAt(360, 225)).toEqual({ anchor: VIEWPORT_ANCHOR, x: 0.25, y: 0.25 });
    hit(null);
    expect(positionAt(720, 450)).toEqual({ anchor: VIEWPORT_ANCHOR, x: 0.5, y: 0.5 });
    place(heading, { left: 0, top: 0, width: 0, height: 0 });
    hit(heading);
    expect(positionAt(720, 450).anchor).toBe(VIEWPORT_ANCHOR);
  });
});

describe("project", () => {
  it("maps a position into the same element's box at another width", () => {
    hit(word);
    const position = positionAt(500, 500);

    viewport(390, 844);
    place(heading, { left: 16, top: 40, width: 358, height: 160 });
    place(paragraph, { left: 16, top: 260, width: 358, height: 900 });

    expect(project(position)).toEqual({ x: 16 + 0.5 * 358, y: 260 + 0.75 * 900 });
  });

  it("maps a viewport position to the same fractions of the receiver's viewport", () => {
    viewport(390, 844);
    expect(project({ anchor: VIEWPORT_ANCHOR, x: 0.5, y: 0.25 })).toEqual({ x: 195, y: 211 });
  });

  it("hides the cursor when its anchor is not rendered at the receiver's width", () => {
    place(paragraph, { left: 0, top: 0, width: 0, height: 0 });
    expect(project({ anchor: 1, x: 0.5, y: 0.5 })).toBeNull();
    expect(project({ anchor: 7, x: 0.5, y: 0.5 })).toBeNull();
  });
});
