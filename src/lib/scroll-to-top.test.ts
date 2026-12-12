import { startScrollToTop } from "@lib/scroll-to-top";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

class FakeButton extends EventTarget {
  hidden = false;

  click() {
    this.dispatchEvent(new Event("click"));
  }
}

let button: FakeButton | null;
let documentElement: { scrollHeight: number; clientHeight: number };
let scrollTo: ReturnType<typeof vi.fn>;

function setReducedMotion(matches: boolean) {
  window.matchMedia = (query: string) => ({ matches, media: query }) as unknown as MediaQueryList;
}

function setPageHeight(content: number, viewport: number) {
  documentElement.scrollHeight = content;
  documentElement.clientHeight = viewport;
}

function renderButton() {
  button = new FakeButton();
  return button;
}

beforeEach(() => {
  button = null;
  documentElement = { scrollHeight: 0, clientHeight: 0 };
  scrollTo = vi.fn();
  vi.stubGlobal("window", Object.assign(new EventTarget(), { scrollTo }));
  vi.stubGlobal("document", {
    querySelector: () => button,
    documentElement,
    body: {},
  });
  setReducedMotion(false);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("startScrollToTop", () => {
  it("does nothing when the button is absent", () => {
    expect(() => startScrollToTop()).not.toThrow();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("hides the button when the page fits the viewport", () => {
    setPageHeight(800, 800);
    const control = renderButton();

    startScrollToTop();

    expect(control.hidden).toBe(true);
  });

  it("shows the button when the page overflows the viewport", () => {
    setPageHeight(2000, 800);
    const control = renderButton();

    startScrollToTop();

    expect(control.hidden).toBe(false);
  });

  it("updates visibility when the page grows", () => {
    setPageHeight(800, 800);
    const control = renderButton();
    startScrollToTop();

    setPageHeight(2000, 800);
    window.dispatchEvent(new Event("resize"));

    expect(control.hidden).toBe(false);
  });

  it("scrolls to the top smoothly on click", () => {
    const control = renderButton();

    startScrollToTop();
    control.click();

    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
  });

  it("scrolls instantly when reduced motion is preferred", () => {
    setReducedMotion(true);
    const control = renderButton();

    startScrollToTop();
    control.click();

    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: "auto" });
  });
});
