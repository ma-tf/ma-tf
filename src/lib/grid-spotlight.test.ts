import { startGridSpotlight } from "@lib/grid-spotlight";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

type Listener = (event: MouseEvent) => void;

function fakeElement() {
  const listeners = new Map<string, Listener>();
  const style = new Map<string, string>();
  return {
    style: {
      setProperty: (name: string, value: string) => {
        style.set(name, value);
      },
      get: (name: string) => style.get(name),
    },
    getBoundingClientRect: () => ({ left: 10, top: 20 }),
    addEventListener: (type: string, listener: Listener) => {
      listeners.set(type, listener);
    },
    removeEventListener: (type: string) => {
      listeners.delete(type);
    },
    fire: (type: string, event: Partial<MouseEvent> = {}) =>
      listeners.get(type)?.(event as MouseEvent),
    listening: (type: string) => listeners.has(type),
  };
}

type FakeElement = ReturnType<typeof fakeElement>;

let frames: Array<() => void>;
let cancelled: number[];

function stubPage({
  container,
  layer = null,
  fine = true,
  reduced = false,
}: {
  container: FakeElement | null;
  layer?: FakeElement | null;
  fine?: boolean;
  reduced?: boolean;
}) {
  vi.stubGlobal("document", {
    querySelector: (selector: string) => (selector === "[data-grid-spotlight]" ? container : layer),
  });
  vi.stubGlobal("window", {
    matchMedia: (query: string) => ({
      matches: query === "(pointer: fine)" ? fine : reduced,
    }),
  });
}

function flush() {
  const pending = frames;
  frames = [];
  for (const frame of pending) frame();
}

beforeEach(() => {
  frames = [];
  cancelled = [];
  vi.stubGlobal("requestAnimationFrame", (callback: () => void) => {
    frames.push(callback);
    return frames.length;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => {
    cancelled.push(id);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("startGridSpotlight", () => {
  it("does nothing without a spotlight container", () => {
    stubPage({ container: null });
    expect(startGridSpotlight()).toBeUndefined();
  });

  it("stands down for coarse pointers", () => {
    const container = fakeElement();
    stubPage({ container, fine: false });
    expect(startGridSpotlight()).toBeUndefined();
    expect(container.listening("mousemove")).toBe(false);
  });

  it("stands down under reduced motion", () => {
    const container = fakeElement();
    stubPage({ container, reduced: true });
    expect(startGridSpotlight()).toBeUndefined();
    expect(container.listening("mousemove")).toBe(false);
  });

  it("moves the spotlight to the pointer relative to the grid layer", () => {
    const container = fakeElement();
    const layer = fakeElement();
    stubPage({ container, layer });
    startGridSpotlight();

    container.fire("mousemove", { clientX: 110, clientY: 70 });
    flush();

    expect(layer.style.get("--grid-x")).toBe("100px");
    expect(layer.style.get("--grid-y")).toBe("50px");
    expect(layer.style.get("--grid-o")).toBe("1");
  });

  it("falls back to the container when there is no grid layer", () => {
    const container = fakeElement();
    stubPage({ container });
    startGridSpotlight();

    container.fire("mousemove", { clientX: 10, clientY: 20 });
    flush();

    expect(container.style.get("--grid-x")).toBe("0px");
  });

  it("cancels a pending frame when the pointer moves again", () => {
    const container = fakeElement();
    stubPage({ container });
    startGridSpotlight();

    container.fire("mousemove", { clientX: 0, clientY: 0 });
    container.fire("mousemove", { clientX: 0, clientY: 0 });

    expect(cancelled).toEqual([1]);
  });

  it("hides the spotlight when the pointer leaves", () => {
    const container = fakeElement();
    stubPage({ container });
    startGridSpotlight();

    container.fire("mousemove", { clientX: 0, clientY: 0 });
    flush();
    container.fire("mouseleave");
    flush();

    expect(container.style.get("--grid-o")).toBe("0");
  });

  it("cancels a pending show when the pointer leaves", () => {
    const container = fakeElement();
    stubPage({ container });
    startGridSpotlight();

    container.fire("mousemove", { clientX: 0, clientY: 0 });
    container.fire("mouseleave");

    expect(cancelled).toEqual([1]);
  });

  it("cleans up listeners, pending frames and the spotlight", () => {
    const container = fakeElement();
    stubPage({ container });
    const stop = startGridSpotlight();

    container.fire("mousemove", { clientX: 0, clientY: 0 });
    stop?.();

    expect(cancelled).toEqual([1]);
    expect(container.style.get("--grid-o")).toBe("0");
    expect(container.listening("mousemove")).toBe(false);
    expect(container.listening("mouseleave")).toBe(false);
  });

  it("cleans up without a pending frame", () => {
    const container = fakeElement();
    stubPage({ container });
    const stop = startGridSpotlight();

    stop?.();

    expect(cancelled).toEqual([]);
  });
});
