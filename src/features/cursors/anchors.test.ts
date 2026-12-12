import { positionAt, project } from "@features/cursors/anchors";
import { VIEWPORT_ANCHOR } from "@features/cursors/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

type Box = { left: number; top: number; width: number; height: number };
type FakeElement = {
  closest: (selector: string) => FakeElement | null;
  getBoundingClientRect: () => Box;
  box: Box;
};

function element(box: Box, anchor: FakeElement | null): FakeElement {
  const self: FakeElement = {
    box,
    closest: () => anchor,
    getBoundingClientRect: () => self.box,
  };
  return self;
}

function viewport(width: number, height: number) {
  vi.stubGlobal("window", { innerWidth: width, innerHeight: height });
}

let heading: FakeElement;
let paragraph: FakeElement;
let word: FakeElement;
let loose: FakeElement;
let anchors: FakeElement[];
let hit: FakeElement | null;

beforeEach(() => {
  heading = element({ left: 100, top: 50, width: 800, height: 100 }, null);
  heading.closest = () => heading;
  paragraph = element({ left: 100, top: 200, width: 800, height: 400 }, null);
  paragraph.closest = () => paragraph;
  word = element({ left: 100, top: 200, width: 800, height: 400 }, paragraph);
  loose = element({ left: 0, top: 0, width: 800, height: 400 }, null);
  anchors = [heading, paragraph];
  hit = null;
  vi.stubGlobal("document", {
    querySelectorAll: () => anchors,
    elementFromPoint: () => hit,
  });
  viewport(1440, 900);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function place(target: FakeElement, box: Box) {
  target.box = box;
}

function pointAt(target: FakeElement | null) {
  hit = target;
}

describe("positionAt", () => {
  it("measures a point as the index of the nearest cursor anchor and a fraction of its box", () => {
    pointAt(word);
    expect(positionAt(300, 300)).toEqual({ anchor: 1, x: 0.25, y: 0.25 });
  });

  it("counts only data-cursor-anchor elements, not ids or other landmarks", () => {
    loose.closest = () => null;
    pointAt(loose);
    expect(positionAt(720, 450).anchor).toBe(VIEWPORT_ANCHOR);
  });

  it("falls back to viewport fractions off any anchor or on a box with no size", () => {
    pointAt(loose);
    expect(positionAt(360, 225)).toEqual({ anchor: VIEWPORT_ANCHOR, x: 0.25, y: 0.25 });
    pointAt(null);
    expect(positionAt(720, 450)).toEqual({ anchor: VIEWPORT_ANCHOR, x: 0.5, y: 0.5 });
    place(heading, { left: 0, top: 0, width: 0, height: 0 });
    pointAt(heading);
    expect(positionAt(720, 450).anchor).toBe(VIEWPORT_ANCHOR);
  });
});

describe("project", () => {
  it("maps a position into the same element's box at another width", () => {
    pointAt(word);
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
