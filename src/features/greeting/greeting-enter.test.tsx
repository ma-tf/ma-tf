// @vitest-environment happy-dom
import { GreetingEnter } from "@features/greeting/greeting-enter";
import { MUSIC_START_EVENT } from "@lib/client/music";
import { navigate } from "astro:transitions/client";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("astro:transitions/client", () => ({ navigate: vi.fn() }));

let root: Root | null = null;
let page: HTMLElement;
let reducedMotion = false;

function link() {
  const anchor = page.querySelector<HTMLAnchorElement>("[data-greeting-enter]");
  if (!anchor) throw new Error("enter link missing");
  return anchor;
}

function click(init: MouseEventInit = {}) {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init });
  act(() => {
    link().dispatchEvent(event);
  });
  return event;
}

function fade(propertyName = "opacity", target: HTMLElement = page) {
  const event = new Event("transitionend", { bubbles: true });
  Object.assign(event, { propertyName });
  target.dispatchEvent(event);
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  reducedMotion = false;
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) => ({ matches: reducedMotion, media: query }) as MediaQueryList,
  );
  vi.mocked(navigate).mockClear();
  page = document.createElement("div");
  page.setAttribute("data-greeting-page", "");
  document.body.append(page);
  root = createRoot(page);
  await act(async () => root?.render(<GreetingEnter />));
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("GreetingEnter", () => {
  it("fades the page out, then navigates home once the opacity transition ends", () => {
    const event = click();

    expect(event.defaultPrevented).toBe(true);
    expect(page.hasAttribute("data-leaving")).toBe(true);
    expect(navigate).not.toHaveBeenCalled();

    fade("transform");
    fade("opacity", link());
    expect(navigate).not.toHaveBeenCalled();

    fade();
    vi.advanceTimersByTime(1000);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith("/");
  });

  it("falls back to navigating when no transition ends", () => {
    click();
    vi.advanceTimersByTime(1000);
    fade();

    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it("starts the music inside the Enter click", () => {
    const started = vi.fn((event: Event) => event.preventDefault());
    window.addEventListener(MUSIC_START_EVENT, started);
    click();
    window.removeEventListener(MUSIC_START_EVENT, started);

    expect(started).toHaveBeenCalledTimes(1);
  });

  it("leaves the music to the new tab on a modified click", () => {
    const started = vi.fn((event: Event) => event.preventDefault());
    window.addEventListener(MUSIC_START_EVENT, started);
    click({ metaKey: true });
    window.removeEventListener(MUSIC_START_EVENT, started);

    expect(started).not.toHaveBeenCalled();
  });

  it("navigates once when Enter is clicked twice", () => {
    click();
    const second = click();
    fade();
    vi.advanceTimersByTime(1000);

    expect(second.defaultPrevented).toBe(true);
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it.each([
    { metaKey: true },
    { ctrlKey: true },
    { shiftKey: true },
    { altKey: true },
    { button: 1 },
  ])("leaves a modified click (%o) to the browser", (init) => {
    const event = click(init);

    expect(event.defaultPrevented).toBe(false);
    expect(page.hasAttribute("data-leaving")).toBe(false);
  });

  it("leaves the link to the browser under reduced motion", () => {
    reducedMotion = true;
    const event = click();

    expect(event.defaultPrevented).toBe(false);
    expect(page.hasAttribute("data-leaving")).toBe(false);
  });
});
