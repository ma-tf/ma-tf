import { bindScrollbar, scrollForThumb, thumbRatio } from "@lib/page-scrollbar";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

describe("thumbRatio", () => {
  it("is the viewport share of the content", () => {
    expect(thumbRatio(800, 3200, 720)).toBe(0.25);
  });

  it("keeps a minimum thumb on very long pages", () => {
    expect(thumbRatio(800, 800_000, 720)).toBeCloseTo(24 / 720);
  });

  it("fills the rail when nothing scrolls", () => {
    expect(thumbRatio(800, 600, 720)).toBe(1);
  });
});

describe("scrollForThumb", () => {
  it("maps the thumb travel onto the scroll range", () => {
    expect(scrollForThumb(270, 720, 180, 2400)).toBe(1200);
  });

  it("clamps outside the travel", () => {
    expect(scrollForThumb(-40, 720, 180, 2400)).toBe(0);
    expect(scrollForThumb(900, 720, 180, 2400)).toBe(2400);
  });
});

class FakeStyle {
  private values = new Map<string, string>();

  setProperty(name: string, value: string) {
    this.values.set(name, value);
  }

  getPropertyValue(name: string) {
    return this.values.get(name) ?? "";
  }
}

class FakeElement extends EventTarget {
  style = new FakeStyle();
  attributes = new Set<string>();
  clientHeight = 0;
  scrollHeight = 0;
  scrollTop = 0;
  offsetHeight = 0;
  rect: { top: number; bottom: number; height: number } = { top: 0, bottom: 0, height: 0 };
  firstElementChild: FakeElement | null = null;
  scrollTo = vi.fn();

  querySelector(selector: string) {
    return selector === "[data-page-scrollbar-thumb]" ? this.firstElementChild : null;
  }

  toggleAttribute(name: string, force: boolean) {
    if (force) this.attributes.add(name);
    else this.attributes.delete(name);
  }

  hasAttribute(name: string) {
    return this.attributes.has(name);
  }

  setAttribute(name: string) {
    this.attributes.add(name);
  }

  removeAttribute(name: string) {
    this.attributes.delete(name);
  }

  getBoundingClientRect() {
    return this.rect as DOMRect;
  }

  setPointerCapture() {}

  hasPointerCapture() {
    return true;
  }

  releasePointerCapture() {}
}

let windowScroll: ReturnType<typeof vi.fn>;

function elementScroller() {
  const scroller = new FakeElement();
  scroller.clientHeight = 200;
  scroller.scrollHeight = 800;
  const rail = new FakeElement();
  rail.clientHeight = 100;
  const thumb = new FakeElement();
  thumb.offsetHeight = 25;
  thumb.rect = { top: 0, bottom: 25, height: 25 };
  rail.firstElementChild = thumb;
  return { scroller, rail, scrollTo: scroller.scrollTo };
}

const press = (rail: FakeElement, type: string, clientY: number) => {
  const event = new Event(type);
  Object.defineProperty(event, "button", { value: 0 });
  Object.defineProperty(event, "clientY", { value: clientY });
  Object.defineProperty(event, "pointerId", { value: 1 });
  rail.dispatchEvent(event);
};

const asElement = (element: FakeElement) => element as unknown as HTMLElement;

beforeEach(() => {
  windowScroll = vi.fn();
  vi.stubGlobal("window", Object.assign(new EventTarget(), { scrollTo: windowScroll }));
  vi.stubGlobal("document", {
    documentElement: new FakeElement(),
    body: new FakeElement(),
    createElement: () => new FakeElement(),
  });
  vi.stubGlobal("getComputedStyle", () => ({ overflowY: "auto" }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("bindScrollbar", () => {
  it("measures an element scroller onto its rail", () => {
    const { scroller, rail } = elementScroller();
    bindScrollbar(asElement(rail), asElement(scroller));
    expect(rail.hasAttribute("data-scrollable")).toBe(true);
    expect(rail.style.getPropertyValue("--page-thumb-ratio")).toBe("0.25");
  });

  it("hides the rail when the element does not scroll", () => {
    const { scroller, rail } = elementScroller();
    scroller.scrollHeight = 200;
    bindScrollbar(asElement(rail), asElement(scroller));
    expect(rail.hasAttribute("data-scrollable")).toBe(false);
  });

  it("scrolls the element, not the window, on a track press", () => {
    const { scroller, rail, scrollTo } = elementScroller();
    bindScrollbar(asElement(rail), asElement(scroller));
    press(rail, "pointerdown", 90);
    expect(scrollTo).toHaveBeenCalledWith({ top: 600, behavior: "instant" });
    expect(windowScroll).not.toHaveBeenCalled();
    expect(rail.hasAttribute("data-dragging")).toBe(true);
    press(rail, "pointerup", 90);
    expect(rail.hasAttribute("data-dragging")).toBe(false);
  });

  it("stops listening once released", () => {
    const { scroller, rail, scrollTo } = elementScroller();
    bindScrollbar(asElement(rail), asElement(scroller))?.release();
    press(rail, "pointerdown", 90);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("binds nothing without a thumb", () => {
    const { scroller } = elementScroller();
    expect(bindScrollbar(asElement(new FakeElement()), asElement(scroller))).toBeNull();
  });
});
