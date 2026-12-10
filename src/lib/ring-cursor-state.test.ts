// @vitest-environment happy-dom
import { isSelectable, proseAt, ringCursorStateAt } from "@lib/ring-cursor-state";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

const byId = (id: string) => document.getElementById(id) as HTMLElement;
const noProse = () => false;
const prose = () => true;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ringCursorStateAt", () => {
  it("rests on the default state with nothing under the pointer", () => {
    expect(ringCursorStateAt(null, prose)).toBe("default");
  });

  it.each([
    [`<a id="t" href="/about"><span>About</span></a>`],
    [`<button id="t">Play</button>`],
    [`<summary id="t">More</summary>`],
    [`<select id="t"></select>`],
    [`<label for="x" id="t">Name</label>`],
    [`<div role="button" id="t"></div>`],
    [`<div role="tab" id="t"></div>`],
    [`<div class="cursor-pointer" id="t"></div>`],
    [`<input type="checkbox" id="t">`],
    [`<input type="submit" id="t">`],
  ])("points at interactive elements: %s", (markup) => {
    document.body.innerHTML = markup;
    expect(ringCursorStateAt(byId("t"), noProse)).toBe("pointer");
  });

  it.each([
    [`<input id="t">`],
    [`<input type="email" id="t">`],
    [`<textarea id="t"></textarea>`],
    [`<div contenteditable id="t"></div>`],
    [`<div class="cursor-text" id="t"></div>`],
  ])("shows the text cursor over fields: %s", (markup) => {
    document.body.innerHTML = markup;
    expect(ringCursorStateAt(byId("t"), noProse)).toBe("text");
  });

  it("leaves a contenteditable switched off alone", () => {
    document.body.innerHTML = `<div contenteditable="false" id="t"></div>`;
    expect(ringCursorStateAt(byId("t"), noProse)).toBe("default");
  });

  it.each([
    [`<button disabled><span id="t">Play</span></button>`],
    [`<a href="/" aria-disabled="true" id="t">Home</a>`],
    [`<div role="button" data-disabled id="t"></div>`],
    [`<input class="cursor-not-allowed" id="t">`],
    [`<fieldset disabled><input id="t"></fieldset>`],
  ])("puts disabled ahead of every other state: %s", (markup) => {
    document.body.innerHTML = markup;
    expect(ringCursorStateAt(byId("t"), prose)).toBe("disabled");
  });

  it("puts fields and controls ahead of prose", () => {
    document.body.innerHTML = `<a href="/" id="t">Link text</a>`;
    expect(ringCursorStateAt(byId("t"), prose)).toBe("pointer");
  });

  it("shows the text cursor over prose", () => {
    document.body.innerHTML = `<p id="t">Words</p>`;
    expect(ringCursorStateAt(byId("t"), prose)).toBe("text");
  });

  it("keeps the default state off prose", () => {
    document.body.innerHTML = `<p id="t">Words</p>`;
    expect(ringCursorStateAt(byId("t"), noProse)).toBe("default");
  });

  it("lets cursor-default opt prose out", () => {
    document.body.innerHTML = `<div class="cursor-default"><p id="t">Words</p></div>`;
    const overProse = vi.fn(prose);
    expect(ringCursorStateAt(byId("t"), overProse)).toBe("default");
    expect(overProse).not.toHaveBeenCalled();
  });
});

describe("isSelectable", () => {
  it("accepts text nobody opted out of selection", () => {
    document.body.innerHTML = `<p id="t">Words</p>`;
    expect(isSelectable(byId("t"))).toBe(true);
  });

  it("rejects text whose ancestor turns selection off", () => {
    document.body.innerHTML = `<div style="user-select: none"><p><span id="t">Words</span></p></div>`;
    expect(isSelectable(byId("t"))).toBe(false);
  });

  it("stops at the nearest element that turns selection back on", () => {
    document.body.innerHTML = `<div style="user-select: none"><p style="user-select: text"><span id="t">Words</span></p></div>`;
    expect(isSelectable(byId("t"))).toBe(true);
  });

  it("reads the prefixed property too", () => {
    document.body.innerHTML = `<p id="t">Words</p>`;
    const real = window.getComputedStyle;
    vi.spyOn(window, "getComputedStyle").mockImplementation((element) => {
      const style = real(element);
      return element.id === "t"
        ? ({ userSelect: "", webkitUserSelect: "none" } as unknown as CSSStyleDeclaration)
        : style;
    });
    expect(isSelectable(byId("t"))).toBe(false);
  });
});

type Rect = { left: number; right: number; top: number; bottom: number };

function caretOn(node: Node | null, rects: Rect[]) {
  Object.defineProperty(document, "caretPositionFromPoint", {
    configurable: true,
    value: () => (node ? { offsetNode: node, offset: 0 } : null),
  });
  vi.spyOn(Range.prototype, "getClientRects").mockReturnValue(rects as unknown as DOMRectList);
}

describe("proseAt", () => {
  afterEach(() => {
    Reflect.deleteProperty(document, "caretPositionFromPoint");
    Reflect.deleteProperty(document, "caretRangeFromPoint");
  });

  const line = { left: 10, right: 110, top: 20, bottom: 40 };

  it("finds selectable text whose line box holds the pointer", () => {
    document.body.innerHTML = `<p id="t">Words</p>`;
    caretOn(byId("t").firstChild, [line]);
    expect(proseAt({ x: 50, y: 30 })).toBe(true);
  });

  it("ignores the nearest caret when the pointer is past the line", () => {
    document.body.innerHTML = `<p id="t">Words</p>`;
    caretOn(byId("t").firstChild, [line]);
    expect(proseAt({ x: 300, y: 30 })).toBe(false);
  });

  it("ignores whitespace-only text", () => {
    document.body.innerHTML = `<p id="t"> \n </p>`;
    caretOn(byId("t").firstChild, [line]);
    expect(proseAt({ x: 50, y: 30 })).toBe(false);
  });

  it("ignores a caret that lands on an element", () => {
    document.body.innerHTML = `<p id="t">Words</p>`;
    caretOn(byId("t"), [line]);
    expect(proseAt({ x: 50, y: 30 })).toBe(false);
  });

  it("ignores text that cannot be selected", () => {
    document.body.innerHTML = `<p id="t" style="user-select: none">Words</p>`;
    caretOn(byId("t").firstChild, [line]);
    expect(proseAt({ x: 50, y: 30 })).toBe(false);
  });

  it("falls back to caretRangeFromPoint", () => {
    document.body.innerHTML = `<p id="t">Words</p>`;
    const text = byId("t").firstChild;
    Object.defineProperty(document, "caretRangeFromPoint", {
      configurable: true,
      value: () => ({ startContainer: text }),
    });
    vi.spyOn(Range.prototype, "getClientRects").mockReturnValue([line] as unknown as DOMRectList);
    expect(proseAt({ x: 50, y: 30 })).toBe(true);
  });
});
