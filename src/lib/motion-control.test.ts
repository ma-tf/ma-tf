import { startEntrancePhase, type EntrancePhase } from "@lib/client/entrance";
import { MODES, startMotionControl } from "@lib/motion-control";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const entrance = vi.hoisted(() => ({
  show: (_phase: string) => {},
  skip: vi.fn(),
  replay: vi.fn(),
  stop: vi.fn(),
}));

vi.mock("@lib/client/entrance", () => ({
  startEntrancePhase: vi.fn((onPhase: (phase: string) => void) => {
    entrance.show = onPhase;
    return { skip: entrance.skip, replay: entrance.replay, stop: entrance.stop };
  }),
}));

class FakeControl extends EventTarget {
  dataset: Record<string, string> = {};
  attributes: Record<string, string> = {};

  setAttribute(name: string, value: string) {
    this.attributes[name] = value;
  }

  getAttribute(name: string) {
    return this.attributes[name] ?? null;
  }

  click() {
    this.dispatchEvent(event("click", { shiftKey: false }));
  }
}

function event(type: string, init: Record<string, unknown> = {}) {
  const result = new Event(type);
  for (const [key, value] of Object.entries(init)) {
    Object.defineProperty(result, key, { value });
  }
  return result;
}

let controls: FakeControl[];
let stop = () => {};

function renderControl() {
  const control = new FakeControl();
  controls.push(control);
  return control;
}

function start(phase: EntrancePhase) {
  stop = startMotionControl();
  entrance.show(phase);
}

function press(control: FakeControl, type: string, pointerType: string, clientX = 0) {
  const init = { pointerType, clientX, clientY: 0 };
  control.dispatchEvent(event(type, init));
  if (type === "pointerup" || type === "pointercancel") window.dispatchEvent(event(type, init));
}

beforeEach(() => {
  controls = [];
  vi.stubGlobal("document", { querySelectorAll: () => controls });
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), {
      setTimeout: (callback: () => void, ms?: number) => globalThis.setTimeout(callback, ms),
      clearTimeout: (id?: ReturnType<typeof setTimeout>) => globalThis.clearTimeout(id),
    }),
  );
});

afterEach(() => {
  stop();
  vi.clearAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("startMotionControl", () => {
  it.each<[EntrancePhase, string]>([
    ["waiting", "skip"],
    ["running", "skip"],
    ["finished", "reset"],
    ["skipped", "reset"],
    ["revisit", "reset"],
    ["declined", "hidden"],
    ["none", "hidden"],
  ])("shows the %s phase as %s", (phase, mode) => {
    expect(MODES[phase]).toBe(mode);
    const control = renderControl();
    start(phase);
    expect(control.dataset.mode).toBe(mode);
  });

  it("labels each mode and keeps every control in sync", () => {
    const first = renderControl();
    const second = renderControl();

    start("running");
    expect(second.getAttribute("aria-label")).toBe("Skip animations");

    entrance.show("finished");
    expect(first.dataset.mode).toBe("reset");
    expect(second.dataset.mode).toBe("reset");
    expect(first.getAttribute("aria-label")).toBe("Reset animations");
    expect(first.dataset.sfx).toBe("click hover focus");
  });

  it("starts one phase per set of controls and stops it on teardown", () => {
    renderControl();
    start("running");
    startMotionControl();
    expect(startEntrancePhase).toHaveBeenCalledOnce();

    stop();
    expect(entrance.stop).toHaveBeenCalledOnce();
  });

  it("skips in skip mode, even with shift held", () => {
    const control = renderControl();
    start("waiting");

    control.dispatchEvent(event("click", { shiftKey: true }));

    expect(entrance.skip).toHaveBeenCalledOnce();
    expect(entrance.replay).not.toHaveBeenCalled();
  });

  it("replays this page on a click and every page on a shift-click in reset mode", () => {
    const control = renderControl();
    start("revisit");

    control.click();
    control.dispatchEvent(event("click", { shiftKey: true }));

    expect(entrance.replay.mock.calls).toEqual([[false], [true]]);
    expect(entrance.skip).not.toHaveBeenCalled();
  });

  describe("touch long-press", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    function release(control: FakeControl) {
      press(control, "pointerup", "touch");
      control.click();
      vi.advanceTimersByTime(100);
    }

    it("replays every page once and swallows the release click", () => {
      const control = renderControl();
      start("revisit");

      press(control, "pointerdown", "touch");
      vi.advanceTimersByTime(500);
      release(control);

      expect(entrance.replay.mock.calls).toEqual([[true]]);
    });

    it("swallows the release click on the next page's control", () => {
      const control = renderControl();
      start("revisit");
      press(control, "pointerdown", "touch");
      vi.advanceTimersByTime(500);
      stop();

      start("running");
      expect(control.dataset.mode).toBe("skip");
      release(control);

      expect(entrance.skip).not.toHaveBeenCalled();
      expect(entrance.replay).toHaveBeenCalledOnce();
    });

    it("stops swallowing clicks once the finger has lifted", () => {
      const control = renderControl();
      start("revisit");

      press(control, "pointerdown", "touch");
      vi.advanceTimersByTime(500);
      press(control, "pointerup", "touch");
      vi.advanceTimersByTime(100);
      control.click();

      expect(entrance.replay.mock.calls).toEqual([[true], [false]]);
    });

    it("leaves a short tap to replay only this page", () => {
      const control = renderControl();
      start("finished");

      press(control, "pointerdown", "touch");
      vi.advanceTimersByTime(200);
      release(control);
      vi.advanceTimersByTime(500);

      expect(entrance.replay.mock.calls).toEqual([[false]]);
    });

    it("ignores a mouse, a pen, or a press that drifts", () => {
      const control = renderControl();
      start("revisit");

      for (const pointerType of ["mouse", "pen"]) {
        press(control, "pointerdown", pointerType);
        vi.advanceTimersByTime(500);
      }
      press(control, "pointerdown", "touch");
      press(control, "pointermove", "touch", 20);
      vi.advanceTimersByTime(500);

      expect(entrance.replay).not.toHaveBeenCalled();
    });

    it("does nothing in skip mode, leaving the tap to skip", () => {
      const control = renderControl();
      start("running");

      press(control, "pointerdown", "touch");
      vi.advanceTimersByTime(500);
      release(control);

      expect(entrance.skip).toHaveBeenCalledOnce();
      expect(entrance.replay).not.toHaveBeenCalled();
    });
  });
});
