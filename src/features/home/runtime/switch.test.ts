import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

class FakeNode extends EventTarget {}

class FakeElement extends FakeNode {
  isTitle = false;
  matching = true;
  closestTo: FakeElement | null = null;

  closest(selector: string) {
    if (selector !== "[data-title]") return null;
    return this.isTitle ? this : this.closestTo;
  }

  matches() {
    return this.matching;
  }

  contains(node: unknown) {
    return node === this;
  }
}

type Target = { propertyName?: string; relatedTarget?: FakeNode | null };

const elements = new Map<string, FakeElement>();
let documentElement: { dataset: Record<string, string> };
let root: EventTarget;

function fire(type: string, target: FakeElement, init: Target = {}) {
  const event = new Event(type);
  Object.defineProperty(event, "target", { value: target });
  if (init.propertyName !== undefined) {
    Object.defineProperty(event, "propertyName", { value: init.propertyName });
  }
  if ("relatedTarget" in init) {
    Object.defineProperty(event, "relatedTarget", { value: init.relatedTarget });
  }
  root.dispatchEvent(event);
}

function out(target: FakeElement, to: FakeNode | null = null) {
  fire("pointerout", target, { relatedTarget: to });
}

function run(target: FakeElement, propertyName = "translate", active = true) {
  const title = target.closest("[data-title]");
  if (title) title.matching = active;
  fire("transitionrun", target, { propertyName });
}

function el(id: string) {
  const element = elements.get(id);
  if (!element) throw new Error(`no element ${id}`);
  return element;
}

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  elements.clear();
  const a = new FakeElement();
  a.isTitle = true;
  const b = new FakeElement();
  b.isTitle = true;
  const inner = new FakeElement();
  inner.closestTo = a;
  const other = new FakeElement();
  for (const [id, element] of [
    ["a", a],
    ["b", b],
    ["inner", inner],
    ["other", other],
  ] as const) {
    elements.set(id, element);
  }
  documentElement = { dataset: {} };
  root = new EventTarget();
  vi.stubGlobal("document", Object.assign(root, { documentElement }));
  vi.stubGlobal("Element", FakeElement);
  vi.stubGlobal("Node", FakeNode);
  vi.stubGlobal("window", {
    setTimeout: (callback: () => void, ms?: number) => globalThis.setTimeout(callback, ms),
    clearTimeout: (id?: ReturnType<typeof setTimeout>) => globalThis.clearTimeout(id),
  });
  const { startHomeSwitch } = await import("@features/home/runtime/switch");
  startHomeSwitch();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("startHomeSwitch", () => {
  const html = () => documentElement;

  it("stays off until a title has started opening", () => {
    expect(html().dataset.switching).toBeUndefined();
  });

  it("is on while a title is open, before any other title can start opening", () => {
    run(el("inner"));

    expect(html().dataset.switching).toBe("");

    vi.advanceTimersByTime(1000);

    expect(html().dataset.switching).toBe("");
  });

  it("holds for the settle window after the open title closes, then clears", () => {
    run(el("inner"));
    out(el("a"), el("b"));
    vi.advanceTimersByTime(149);

    expect(html().dataset.switching).toBe("");

    vi.advanceTimersByTime(1);

    expect(html().dataset.switching).toBeUndefined();
  });

  it("stays on when the next title opens inside the settle window", () => {
    run(el("inner"));
    out(el("a"), el("b"));
    run(el("b"));
    vi.advanceTimersByTime(150);

    expect(html().dataset.switching).toBe("");

    out(el("b"), null);
    vi.advanceTimersByTime(150);

    expect(html().dataset.switching).toBeUndefined();
  });

  it("forgets an open title when a navigation swaps the page out", () => {
    run(el("inner"));
    root.dispatchEvent(new Event("astro:before-swap"));

    expect(html().dataset.switching).toBeUndefined();

    run(el("b"), "translate", false);
    vi.advanceTimersByTime(150);

    expect(html().dataset.switching).toBeUndefined();
  });

  it("ignores closing transitions, other properties and moves within a title", () => {
    run(el("inner"), "translate", false);
    run(el("inner"), "opacity");
    out(el("inner"), el("a"));

    expect(html().dataset.switching).toBeUndefined();
  });
});
