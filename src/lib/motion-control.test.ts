// @vitest-environment happy-dom
import {
  RESOLVE_END_EVENT,
  RESOLVE_START_EVENT,
  isResolveRunning,
  startTitleResolve,
} from "@lib/glyph-resolve";
import { startMotionControl } from "@lib/motion-control";
import { TYPEWRITER_END_EVENT, TYPEWRITER_START_EVENT } from "@lib/typewriter";
import { navigate } from "astro:transitions/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("astro:transitions/client", () => ({ navigate: vi.fn() }));

const originalMatchMedia = window.matchMedia.bind(window);

function setReducedMotion(matches: boolean) {
  window.matchMedia = (query: string) => ({ matches, media: query }) as MediaQueryList;
}

function renderControl() {
  document.body.insertAdjacentHTML(
    "beforeend",
    '<button type="button" data-motion-control></button>',
  );
  const controls = document.querySelectorAll<HTMLElement>("[data-motion-control]");
  const control = controls[controls.length - 1];
  if (!control) throw new Error("motion control missing");
  return control;
}

function addEntrance() {
  const entrance = document.createElement("div");
  entrance.className = "animate-fade-up";
  document.body.append(entrance);
  return entrance;
}

function finishedAnimation() {
  return { playState: "finished", finished: Promise.resolve() } as unknown as Animation;
}

function runningAnimation() {
  return {
    playState: "running",
    finished: new Promise<Animation>(() => {}),
  } as unknown as Animation;
}

function press(control: HTMLElement, type: string, pointerType: string, clientX = 0) {
  control.dispatchEvent(new PointerEvent(type, { pointerType, clientX, clientY: 0 }));
}

function currentPath() {
  return location.pathname.replace(/\/+$/, "") || "/";
}

function visitedPages(): unknown {
  return JSON.parse(sessionStorage.getItem("visited-pages") ?? "[]");
}

beforeEach(() => {
  document.body.innerHTML = "";
  document.documentElement.removeAttribute("data-motion");
  sessionStorage.clear();
  setReducedMotion(false);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.mocked(navigate).mockClear();
  window.matchMedia = originalMatchMedia;
});

describe("startMotionControl", () => {
  it("hides the control when reduced motion is preferred", () => {
    setReducedMotion(true);
    const control = renderControl();
    addEntrance();

    startMotionControl();

    expect(control.dataset.mode).toBe("hidden");
  });

  it("hides the control when the page has no entrance", () => {
    const control = renderControl();

    startMotionControl();

    expect(control.dataset.mode).toBe("hidden");
  });

  it("detects responsive-prefixed entrances such as md:animate-fade-in", () => {
    const entrance = document.createElement("div");
    entrance.className = "md:animate-fade-in";
    document.body.append(entrance);
    const control = renderControl();

    startMotionControl();

    expect(control.dataset.mode).toBe("reset");
  });

  it("ignores the scroll-driven animate-fade-in-scroll", () => {
    const scroller = document.createElement("div");
    scroller.className = "animate-fade-in-scroll";
    document.body.append(scroller);
    const control = renderControl();

    startMotionControl();

    expect(control.dataset.mode).toBe("hidden");
  });

  it("starts in reset mode on a repeat visit", () => {
    document.documentElement.dataset.motion = "skipped";
    addEntrance();
    const control = renderControl();

    startMotionControl();

    expect(control.dataset.mode).toBe("reset");
    expect(control.getAttribute("aria-label")).toBe("Reset animations");
  });

  it("skip click marks the visit skipped and flips to reset", () => {
    addEntrance().getAnimations = () => [runningAnimation()];
    const control = renderControl();

    startMotionControl();

    expect(control.dataset.mode).toBe("skip");
    expect(control.getAttribute("aria-label")).toBe("Skip animations");

    control.click();

    expect(document.documentElement.dataset.motion).toBe("skipped");
    expect(control.dataset.mode).toBe("reset");
  });

  it("reset click forgets the current page and replays it in place", () => {
    sessionStorage.setItem("visited-pages", JSON.stringify([currentPath(), "/elsewhere"]));
    document.documentElement.dataset.motion = "skipped";
    addEntrance();
    const control = renderControl();

    startMotionControl();

    expect(control.dataset.mode).toBe("reset");

    control.click();

    expect(visitedPages()).toEqual(["/elsewhere"]);
    expect(navigate).toHaveBeenCalledWith(window.location.href, { history: "replace" });
  });

  it("shift-click in reset mode forgets every page and replays this one", () => {
    sessionStorage.setItem("visited-pages", JSON.stringify(["/", "/about", "/elsewhere"]));
    document.documentElement.dataset.motion = "revisit";
    addEntrance();
    const control = renderControl();

    startMotionControl();
    control.dispatchEvent(new MouseEvent("click", { shiftKey: true }));

    expect(visitedPages()).toEqual([]);
    expect(navigate).toHaveBeenCalledWith(window.location.href, { history: "replace" });
  });

  it("shift-click in skip mode only skips", () => {
    sessionStorage.setItem("visited-pages", JSON.stringify(["/about"]));
    addEntrance().getAnimations = () => [runningAnimation()];
    const control = renderControl();

    startMotionControl();
    expect(control.dataset.mode).toBe("skip");
    control.dispatchEvent(new MouseEvent("click", { shiftKey: true }));

    expect(visitedPages()).toEqual(["/about"]);
    expect(document.documentElement.dataset.motion).toBe("skipped");
    expect(navigate).not.toHaveBeenCalled();
  });

  describe("touch long-press", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    function revisitControl() {
      sessionStorage.setItem("visited-pages", JSON.stringify([currentPath(), "/about"]));
      document.documentElement.dataset.motion = "revisit";
      addEntrance();
      return renderControl();
    }

    function release(control: HTMLElement) {
      press(control, "pointerup", "touch");
      control.click();
      vi.advanceTimersByTime(100);
    }

    it("forgets every page, replays once and swallows the release click", () => {
      const control = revisitControl();

      startMotionControl();
      press(control, "pointerdown", "touch");
      vi.advanceTimersByTime(500);
      release(control);

      expect(visitedPages()).toEqual([]);
      expect(navigate).toHaveBeenCalledTimes(1);
    });

    it("swallows the release click on the next page's control", () => {
      const control = revisitControl();

      const stop = startMotionControl();
      press(control, "pointerdown", "touch");
      vi.advanceTimersByTime(500);
      stop();
      delete document.documentElement.dataset.motion;
      document.querySelector<HTMLElement>(".animate-fade-up")!.getAnimations = () => [
        runningAnimation(),
      ];
      startMotionControl();
      expect(control.dataset.mode).toBe("skip");
      release(control);

      expect(document.documentElement.dataset.motion).toBeUndefined();
      expect(control.dataset.mode).toBe("skip");
      expect(navigate).toHaveBeenCalledTimes(1);
    });

    it("stops swallowing clicks once the finger has lifted", () => {
      const control = revisitControl();

      startMotionControl();
      press(control, "pointerdown", "touch");
      vi.advanceTimersByTime(500);
      press(control, "pointerup", "touch");
      vi.advanceTimersByTime(100);
      control.click();

      expect(navigate).toHaveBeenCalledTimes(2);
    });

    it("leaves a short tap to reset only the current page", () => {
      const control = revisitControl();

      startMotionControl();
      press(control, "pointerdown", "touch");
      vi.advanceTimersByTime(200);
      release(control);
      vi.advanceTimersByTime(500);

      expect(visitedPages()).toEqual(["/about"]);
      expect(navigate).toHaveBeenCalledTimes(1);
    });

    it("ignores a mouse, a pen, or a press that drifts", () => {
      const control = revisitControl();

      startMotionControl();
      for (const pointerType of ["mouse", "pen"]) {
        press(control, "pointerdown", pointerType);
        vi.advanceTimersByTime(500);
      }
      press(control, "pointerdown", "touch");
      press(control, "pointermove", "touch", 20);
      vi.advanceTimersByTime(500);

      expect(visitedPages()).toEqual([currentPath(), "/about"]);
      expect(navigate).not.toHaveBeenCalled();
    });

    it("does nothing in skip mode, leaving the tap to skip", () => {
      addEntrance().getAnimations = () => [runningAnimation()];
      const control = renderControl();

      startMotionControl();
      press(control, "pointerdown", "touch");
      vi.advanceTimersByTime(500);
      release(control);

      expect(document.documentElement.dataset.motion).toBe("skipped");
      expect(navigate).not.toHaveBeenCalled();
    });
  });

  it("flips to reset once entrance animations finish", () => {
    addEntrance().getAnimations = () => [finishedAnimation()];
    const control = renderControl();

    startMotionControl();

    expect(control.dataset.mode).toBe("reset");
  });

  it("keeps every control in sync", () => {
    addEntrance().getAnimations = () => [finishedAnimation()];
    const first = renderControl();
    const second = renderControl();

    startMotionControl();

    expect(first.dataset.mode).toBe("reset");
    expect(second.dataset.mode).toBe("reset");

    window.dispatchEvent(new Event(TYPEWRITER_START_EVENT));

    expect(first.dataset.mode).toBe("skip");
    expect(second.dataset.mode).toBe("skip");
    expect(second.getAttribute("aria-label")).toBe("Skip animations");
  });

  it("typewriter start forces skip mode until it ends", () => {
    addEntrance().getAnimations = () => [finishedAnimation()];
    const control = renderControl();

    startMotionControl();

    expect(control.dataset.mode).toBe("reset");

    window.dispatchEvent(new Event(TYPEWRITER_START_EVENT));

    expect(control.dataset.mode).toBe("skip");
    expect(control.getAttribute("aria-label")).toBe("Skip animations");

    window.dispatchEvent(new Event(TYPEWRITER_END_EVENT));

    expect(control.dataset.mode).toBe("reset");
  });

  it("title resolve start forces skip mode until it ends", () => {
    addEntrance().getAnimations = () => [finishedAnimation()];
    const control = renderControl();

    startMotionControl();
    expect(control.dataset.mode).toBe("reset");

    window.dispatchEvent(new Event(RESOLVE_START_EVENT));
    expect(control.dataset.mode).toBe("skip");

    window.dispatchEvent(new Event(RESOLVE_END_EVENT));
    expect(control.dataset.mode).toBe("reset");
  });

  it("stays on skip while the title resolve runs, and skip finishes it", () => {
    addEntrance().getAnimations = () => [finishedAnimation()];
    document.body.insertAdjacentHTML(
      "beforeend",
      '<span data-title><a href="/blog"><span data-glyph="B" data-glyph-index="0">B</span></a></span>',
    );
    const stop = startTitleResolve();
    const control = renderControl();

    startMotionControl();
    expect(isResolveRunning()).toBe(true);
    expect(control.dataset.mode).toBe("skip");

    control.click();

    expect(isResolveRunning()).toBe(false);
    expect(document.querySelector("[data-glyph]")?.hasAttribute("data-resolved")).toBe(true);
    expect(document.documentElement.dataset.motion).toBe("skipped");
    expect(control.dataset.mode).toBe("reset");
    stop();
  });
});
