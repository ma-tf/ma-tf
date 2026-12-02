// @vitest-environment happy-dom
import { bindScrollbar, scrollForThumb, thumbRatio } from "@lib/page-scrollbar";
import { describe, expect, it, vi } from "vite-plus/test";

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

function elementScroller() {
  document.body.innerHTML = `<p id="scroller"></p><div id="rail"><div data-page-scrollbar-thumb></div></div>`;
  const scroller = document.getElementById("scroller") as HTMLElement;
  const rail = document.getElementById("rail") as HTMLElement;
  const thumb = rail.firstElementChild as HTMLElement;
  Object.defineProperties(scroller, {
    clientHeight: { value: 200, configurable: true },
    scrollHeight: { value: 800, configurable: true },
  });
  Object.defineProperty(rail, "clientHeight", { value: 100 });
  Object.defineProperty(thumb, "offsetHeight", { value: 25 });
  thumb.getBoundingClientRect = () => ({ top: 0, bottom: 25, height: 25 }) as DOMRect;
  rail.setPointerCapture = vi.fn();
  rail.hasPointerCapture = () => true;
  rail.releasePointerCapture = vi.fn();
  const scrollTo = vi.fn() as typeof scroller.scrollTo;
  scroller.scrollTo = scrollTo;
  return { scroller, rail, scrollTo };
}

const press = (rail: HTMLElement, type: string, clientY: number) =>
  rail.dispatchEvent(new PointerEvent(type, { button: 0, clientY, pointerId: 1 }));

describe("bindScrollbar", () => {
  it("measures an element scroller onto its rail", () => {
    const { scroller, rail } = elementScroller();
    bindScrollbar(rail, scroller);
    expect(rail.hasAttribute("data-scrollable")).toBe(true);
    expect(rail.style.getPropertyValue("--page-thumb-ratio")).toBe("0.25");
  });

  it("hides the rail when the element does not scroll", () => {
    const { scroller, rail } = elementScroller();
    Object.defineProperty(scroller, "scrollHeight", { value: 200 });
    bindScrollbar(rail, scroller);
    expect(rail.hasAttribute("data-scrollable")).toBe(false);
  });

  it("scrolls the element, not the window, on a track press", () => {
    const { scroller, rail, scrollTo } = elementScroller();
    const windowScroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    bindScrollbar(rail, scroller);
    press(rail, "pointerdown", 90);
    expect(scrollTo).toHaveBeenCalledWith({ top: 600, behavior: "instant" });
    expect(windowScroll).not.toHaveBeenCalled();
    expect(rail.hasAttribute("data-dragging")).toBe(true);
    press(rail, "pointerup", 90);
    expect(rail.hasAttribute("data-dragging")).toBe(false);
    windowScroll.mockRestore();
  });

  it("stops listening once released", () => {
    const { scroller, rail, scrollTo } = elementScroller();
    bindScrollbar(rail, scroller)?.release();
    press(rail, "pointerdown", 90);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("binds nothing without a thumb", () => {
    const { scroller } = elementScroller();
    expect(bindScrollbar(document.createElement("div"), scroller)).toBeNull();
  });
});
