import type { FragmentBox } from "@features/home/runtime/fragment-placement";

// @vitest-environment happy-dom
import {
  createFragmentsRuntime,
  DEFAULT_RUNTIME,
  initialFragmentsState,
  reduceFragments,
  startHomeFragments,
} from "@features/home/runtime/fragments";
import { HOME_RESOLVE_MS, HOME_RESOLVE_STEP_MS, resolveSpan } from "@lib/home-load";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const sfx = vi.hoisted(() => ({ holds: [] as string[] }));

vi.mock("@lib/loop-sfx", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@lib/loop-sfx")>()),
  holdLoopSfx: (name: string) => {
    sfx.holds.push(name);
    return () => {};
  },
}));

const SIZE = { width: 1440, height: 900 };

function started(seed = 42, reserved: FragmentBox[] = []) {
  const state = initialFragmentsState(seed, 6);
  return reduceFragments(state, { type: "start", size: SIZE, reserved });
}

function grown(seed = 42) {
  let state = started(seed).state;
  state = reduceFragments(state, { type: "tick" }).state;
  state = reduceFragments(state, { type: "tick" }).state;
  return state;
}

function rect(x: number, y: number, width: number, height: number) {
  return {
    x,
    y,
    left: x,
    top: y,
    width,
    height,
    right: x + width,
    bottom: y + height,
    toJSON: () => ({}),
  } as DOMRect;
}

function mockReduced(matches = false) {
  const listeners: Array<() => void> = [];
  let reduced = matches;
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        get matches() {
          return query === "(prefers-reduced-motion: reduce)" ? reduced : false;
        },
        media: query,
        addEventListener: (_type: string, listener: () => void) => {
          listeners.push(listener);
        },
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
  return (value: boolean) => {
    reduced = value;
    for (const listener of listeners) listener();
  };
}

function mockFrames() {
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    callback(0);
    return 1;
  });
}

function mockObserver() {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
}

beforeEach(() => {
  document.body.innerHTML = "";
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("fragment runtime", () => {
  it("exposes the reducer through a runtime handle", () => {
    const runtime = createFragmentsRuntime(42);
    const effects = runtime.dispatch({ type: "start", size: SIZE, reserved: [] });

    expect(runtime.state().visible).toHaveLength(1);
    expect(effects.some((effect) => effect.type === "schedule")).toBe(true);
  });

  it("starts with one visible fragment, two pending and a hold", () => {
    const transition = started();

    expect(transition.state.visible).toHaveLength(1);
    expect(transition.state.pending).toHaveLength(2);
    expect(transition.effects.filter((effect) => effect.type === "place")).toHaveLength(1);
    expect(transition.effects.filter((effect) => effect.type === "reveal")).toHaveLength(1);
    expect(transition.effects.filter((effect) => effect.type === "schedule")).toHaveLength(1);
  });

  it("grows to three over two ticks", () => {
    let state = started().state;

    state = reduceFragments(state, { type: "tick" }).state;
    expect(state.visible).toHaveLength(2);

    state = reduceFragments(state, { type: "tick" }).state;
    expect(state.visible).toHaveLength(3);
    expect(state.pending).toHaveLength(0);
  });

  it("retires the oldest as a replacement arrives", () => {
    const state = grown();
    const before = state.visible.map((fragment) => fragment.slot);
    const transition = reduceFragments(state, { type: "tick" });

    expect(transition.state.visible).toHaveLength(3);
    expect(transition.state.retiring).toHaveLength(1);
    expect(transition.effects.some((effect) => effect.type === "retire")).toBe(true);
    expect(transition.effects.filter((effect) => effect.type === "place")).toHaveLength(1);
    expect(transition.state.visible.some((fragment) => before.includes(fragment.slot))).toBe(true);

    const retired = reduceFragments(transition.state, {
      type: "retired",
      slot: transition.state.retiring[0]!,
    });
    expect(retired.state.retiring).toHaveLength(0);
  });

  it("preserves the visible count across a resize", () => {
    const transition = reduceFragments(grown(), {
      type: "resize",
      size: { width: 1200, height: 800 },
      reserved: [],
    });

    expect(transition.state.visible).toHaveLength(3);
    expect(transition.state.size).toEqual({ width: 1200, height: 800 });
    expect(transition.effects.filter((effect) => effect.type === "hide")).toHaveLength(6);
  });

  it("shows every placed fragment without scheduling under reduced motion", () => {
    const transition = reduceFragments(grown(), { type: "reduced", value: true });

    expect(transition.state.visible).toHaveLength(3);
    expect(transition.effects.some((effect) => effect.type === "schedule")).toBe(false);

    const resumed = reduceFragments(transition.state, { type: "reduced", value: false });
    expect(resumed.effects.some((effect) => effect.type === "schedule")).toBe(true);
  });

  it("pauses the hold while the document is hidden", () => {
    const hidden = reduceFragments(started().state, { type: "visibility", value: "hidden" });
    expect(hidden.state.paused).toBe(true);
    expect(hidden.effects).toContainEqual({ type: "stop" });

    const visible = reduceFragments(hidden.state, { type: "visibility", value: "visible" });
    expect(visible.state.paused).toBe(false);
    expect(visible.effects.some((effect) => effect.type === "schedule")).toBe(true);
  });

  it("refreshes reserves without moving anything", () => {
    const reserved = [{ x: 0, y: 0, width: 100, height: 100 }];
    const transition = reduceFragments(started().state, { type: "obstacles", reserved });

    expect(transition.state.reserved).toEqual(reserved);
    expect(transition.effects).toEqual([]);
  });

  it("cycles a single fragment when only one box fits", () => {
    const reserved = [
      { x: 0, y: 0, width: 1440, height: 40 },
      { x: 0, y: 208, width: 1440, height: 692 },
      { x: 0, y: 0, width: 40, height: 900 },
      { x: 312, y: 0, width: 1128, height: 900 },
    ];
    const state = started(42, reserved).state;
    expect(state.visible).toHaveLength(1);

    const transition = reduceFragments(state, { type: "tick" });
    expect(transition.state.visible).toHaveLength(1);
    expect(transition.effects.some((effect) => effect.type === "retire")).toBe(true);
  });

  it("clears the layer on hover and shows the first topic fragment a second later", () => {
    const transition = reduceFragments(grown(), {
      type: "topic",
      topic: "ember",
      slots: [2, 3, 4],
    });

    expect(transition.effects.filter((effect) => effect.type === "hide")).toHaveLength(6);
    expect(transition.state.topic).toBe("ember");
    expect(transition.state.visible).toEqual([]);
    expect(transition.effects).toContainEqual({ type: "schedule", delay: 1000 });

    const first = reduceFragments(transition.state, { type: "tick" });
    expect(first.state.visible.map((fragment) => fragment.slot)).toEqual([2]);
    expect(first.effects.some((effect) => effect.type === "schedule")).toBe(false);
  });

  it("waits for each topic fragment to settle, then holds before the next", () => {
    let state = reduceFragments(grown(), {
      type: "topic",
      topic: "ember",
      slots: [2, 3, 4, 5],
    }).state;
    state = reduceFragments(state, { type: "tick" }).state;

    const early = reduceFragments(state, { type: "settled", slot: 3 });
    expect(early.effects).toEqual([]);

    const settled = reduceFragments(state, { type: "settled", slot: 2 });
    expect(settled.effects).toEqual([{ type: "schedule", delay: DEFAULT_RUNTIME.topicHold }]);
    expect(DEFAULT_RUNTIME.topicHold).toBe(6000);
    expect(reduceFragments(settled.state, { type: "settled", slot: 2 }).effects).toEqual([]);

    state = reduceFragments(settled.state, { type: "tick" }).state;
    expect(state.visible.map((fragment) => fragment.slot)).toEqual([2, 3]);
    state = reduceFragments(state, { type: "settled", slot: 3 }).state;
    state = reduceFragments(state, { type: "tick" }).state;
    expect(state.visible.map((fragment) => fragment.slot)).toEqual([2, 3, 4]);

    const full = reduceFragments(state, { type: "settled", slot: 4 });
    expect(full.effects).toEqual([]);
    const held = reduceFragments(full.state, { type: "tick" });
    expect(held.state.visible.map((fragment) => fragment.slot)).toEqual([2, 3, 4]);
    expect(held.state.retiring).toEqual([]);
    expect(held.effects).toEqual([{ type: "stop" }]);
  });

  it("stops a topic with fewer than three fragments once all are shown", () => {
    let state = reduceFragments(grown(), {
      type: "topic",
      topic: "ember",
      slots: [2, 3],
    }).state;
    state = reduceFragments(state, { type: "tick" }).state;
    state = reduceFragments(state, { type: "settled", slot: 2 }).state;
    state = reduceFragments(state, { type: "tick" }).state;
    expect(state.visible.map((fragment) => fragment.slot)).toEqual([2, 3]);

    const settled = reduceFragments(state, { type: "settled", slot: 3 });
    expect(settled.effects).toEqual([]);
    const held = reduceFragments(settled.state, { type: "tick" });
    expect(held.state.visible.map((fragment) => fragment.slot)).toEqual([2, 3]);
    expect(held.effects.some((effect) => effect.type === "reveal")).toBe(false);
  });

  it("holds a single-fragment topic without rotating", () => {
    const hovered = reduceFragments(grown(), {
      type: "topic",
      topic: "gray",
      slots: [3],
    }).state;
    const state = reduceFragments(hovered, { type: "tick" }).state;
    expect(state.visible.map((fragment) => fragment.slot)).toEqual([3]);

    const settled = reduceFragments(state, { type: "settled", slot: 3 });
    expect(settled.effects).toEqual([]);
    const held = reduceFragments(settled.state, { type: "tick" });
    expect(held.state.visible.map((fragment) => fragment.slot)).toEqual([3]);
    expect(held.effects.some((effect) => effect.type === "schedule")).toBe(false);
  });

  it("resumes a hidden topic from where it settled", () => {
    let state = reduceFragments(grown(), {
      type: "topic",
      topic: "ember",
      slots: [2, 3, 4],
    }).state;
    state = reduceFragments(state, { type: "tick" }).state;
    state = reduceFragments(state, { type: "visibility", value: "hidden" }).state;

    const typing = reduceFragments(state, { type: "visibility", value: "visible" });
    expect(typing.effects).toEqual([]);

    const settled = reduceFragments(state, { type: "settled", slot: 2 });
    expect(settled.effects).toEqual([]);
    const resumed = reduceFragments(settled.state, { type: "visibility", value: "visible" });
    expect(resumed.effects).toEqual([{ type: "schedule", delay: DEFAULT_RUNTIME.topicHold }]);
  });

  it("restarts a topic's delay when it was hidden before the first fragment", () => {
    let state = reduceFragments(grown(), {
      type: "topic",
      topic: "ember",
      slots: [2, 3, 4],
    }).state;
    state = reduceFragments(state, { type: "visibility", value: "hidden" }).state;

    const resumed = reduceFragments(state, { type: "visibility", value: "visible" });
    expect(resumed.effects).toContainEqual({
      type: "schedule",
      delay: DEFAULT_RUNTIME.topicDelay,
    });
  });

  it("ignores settled fragments in the seeded loop", () => {
    const state = started().state;
    const slot = state.visible[0]?.slot ?? -1;
    expect(reduceFragments(state, { type: "settled", slot })).toEqual({ state, effects: [] });
  });

  it("resumes the seeded loop when the pointer leaves", () => {
    const hovered = reduceFragments(grown(), {
      type: "topic",
      topic: "ember",
      slots: [2, 3, 4],
    }).state;

    const resumed = reduceFragments(hovered, { type: "topic", topic: null, slots: [] });

    expect(resumed.state.topic).toBeNull();
    expect(resumed.state.visible).toHaveLength(1);
    expect(resumed.effects.some((effect) => effect.type === "schedule")).toBe(true);
  });

  it("places every topic fragment under reduced motion", () => {
    const reduced = reduceFragments(grown(), { type: "reduced", value: true }).state;
    const transition = reduceFragments(reduced, {
      type: "topic",
      topic: "ember",
      slots: [2, 3, 4],
    });

    expect(transition.state.visible.map((fragment) => fragment.slot)).toEqual([2, 3, 4]);
    expect(transition.effects.some((effect) => effect.type === "schedule")).toBe(false);
  });
});

describe("startHomeFragments", () => {
  function renderPage() {
    document.body.innerHTML = [
      "<div data-home-fragments>",
      ...["ember", "ember", "ember", "ember", "gray", "taupe", "taupe"].map(
        (topic, index) =>
          `<p data-home-fragment data-fragment-topic="${topic}" hidden class="invisible opacity-0">fragment ${index}</p>`,
      ),
      "</div>",
      '<span data-title data-wash="ember"><a href="/photography">ember</a></span>',
      '<span data-title data-wash="gray"><a href="/graphics">gray</a></span>',
      '<span data-title data-wash="taupe"><a href="/music">taupe</a></span>',
      '<span data-fragments-avoid data-kind="title"></span>',
      '<div data-fragments-avoid data-kind="prev"></div>',
      "<footer data-fragments-avoid></footer>",
    ].join("");

    const root = document.querySelector<HTMLElement>("[data-home-fragments]");
    if (!root) throw new Error("missing root");
    vi.spyOn(root, "getBoundingClientRect").mockReturnValue(rect(0, 0, 1440, 900));
    vi.spyOn(
      document.querySelector<HTMLElement>('[data-kind="title"]')!,
      "getBoundingClientRect",
    ).mockReturnValue(rect(0, 250, 720, 400));
    vi.spyOn(
      document.querySelector<HTMLElement>('[data-kind="prev"]')!,
      "getBoundingClientRect",
    ).mockReturnValue(rect(900, 100, 476, 700));
    vi.spyOn(
      document.querySelector<HTMLElement>("footer")!,
      "getBoundingClientRect",
    ).mockReturnValue(rect(0, 884, 1440, 16));
    return root;
  }

  it("places the first fragment and grows to three", () => {
    vi.useFakeTimers();
    const root = renderPage();
    mockReduced();
    mockFrames();
    mockObserver();

    startHomeFragments();

    const fragments = Array.from(root.querySelectorAll<HTMLElement>("[data-home-fragment]"));
    const shown = () => fragments.filter((fragment) => !fragment.hidden);
    expect(root.dataset.seed).toMatch(/^\d+$/);
    expect(shown()).toHaveLength(1);
    expect(shown()[0]?.style.left).toMatch(/px$/);
    expect(shown()[0]?.style.top).toMatch(/px$/);
    expect(shown()[0]?.style.transitionDuration).toBe(`${DEFAULT_RUNTIME.fade}ms`);
    expect(shown()[0]?.classList.contains("invisible")).toBe(false);

    const first = shown()[0];
    if (!first) throw new Error("missing fragment");
    expect(first.style.transform).toMatch(/^translateZ\([\d.]+px\) rotateX\(-?[\d.]+deg\)$/);
    const angle = Number(/rotateX\((-?[\d.]+)deg\)/.exec(first.style.transform)?.[1]);
    const centre = Number.parseFloat(first.style.top) + 60;
    expect(Math.sign(angle)).toBe(centre < SIZE.height / 2 ? -1 : 1);

    vi.advanceTimersByTime(12000);
    expect(shown()).toHaveLength(3);

    vi.advanceTimersByTime(6000);
    expect(shown()).toHaveLength(4);

    vi.advanceTimersByTime(DEFAULT_RUNTIME.fade);
    expect(shown()).toHaveLength(3);
  });

  it("types each fragment in without a caret", () => {
    vi.useFakeTimers();
    const root = renderPage();
    mockReduced();
    mockFrames();
    mockObserver();

    startHomeFragments();

    const first = Array.from(root.querySelectorAll<HTMLElement>("[data-home-fragment]")).find(
      (fragment) => !fragment.hidden,
    );
    if (!first) throw new Error("missing fragment");
    expect(first.classList.contains("typewriter-active")).toBe(true);
    expect(first.querySelector(".typewriter-caret")).toBeNull();

    const chars = first.querySelectorAll(".typewriter-char");
    expect(chars.length).toBeGreaterThan(1);
    expect(first.querySelectorAll(".typewriter-char-typed")).toHaveLength(0);

    vi.advanceTimersByTime(20);
    const typed = first.querySelectorAll(".typewriter-char-typed").length;
    expect(typed).toBeGreaterThan(0);
    expect(typed).toBeLessThan(chars.length);

    vi.advanceTimersByTime(1000);
    expect(first.querySelectorAll(".typewriter-char-typed")).toHaveLength(chars.length);
  });

  it("resolves a fragment's glyphs left to right once typing completes", () => {
    vi.useFakeTimers();
    const root = renderPage();
    mockReduced();
    mockFrames();
    mockObserver();

    startHomeFragments();

    const first = Array.from(root.querySelectorAll<HTMLElement>("[data-home-fragment]")).find(
      (fragment) => !fragment.hidden,
    );
    if (!first) throw new Error("missing fragment");
    const glyphs = Array.from(first.querySelectorAll<HTMLElement>("[data-glyph]"));
    const resolved = () => glyphs.filter((glyph) => glyph.dataset.resolved !== undefined);
    expect(glyphs).toHaveLength(9);
    expect(first.querySelector(".typewriter-char:not([data-glyph])")?.textContent).toBe(" ");

    vi.advanceTimersByTime(60);
    expect(first.querySelectorAll(".typewriter-char-typed")).toHaveLength(10);
    expect(resolved()).toHaveLength(0);

    vi.advanceTimersByTime(HOME_RESOLVE_MS + HOME_RESOLVE_STEP_MS * 2);
    const partial = resolved();
    expect(partial.length).toBeGreaterThan(0);
    expect(partial.length).toBeLessThan(9);
    expect(partial).toEqual(glyphs.slice(0, partial.length));

    vi.advanceTimersByTime(resolveSpan(9));
    expect(resolved()).toHaveLength(9);
  });

  it("cancels a fragment's resolve cleanly on teardown", () => {
    vi.useFakeTimers();
    const root = renderPage();
    mockReduced();
    mockFrames();
    mockObserver();

    const stop = startHomeFragments();
    vi.advanceTimersByTime(60 + HOME_RESOLVE_MS + HOME_RESOLVE_STEP_MS);
    const count = root.querySelectorAll("[data-resolved]").length;
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThan(9);

    stop();
    vi.advanceTimersByTime(5000);
    expect(root.querySelectorAll("[data-resolved]")).toHaveLength(count);
  });

  it("holds a fragment hidden and silent during a flight, and drops it on teardown", async () => {
    vi.useFakeTimers();
    const root = renderPage();
    mockReduced();
    mockFrames();
    mockObserver();
    sfx.holds.length = 0;
    document.documentElement.dataset.flight = "right";

    const stop = startHomeFragments();
    const first = Array.from(root.querySelectorAll<HTMLElement>("[data-home-fragment]")).find(
      (fragment) => !fragment.hidden,
    );
    if (!first) throw new Error("missing fragment");
    vi.advanceTimersByTime(5000);

    expect(first.classList.contains("typewriter-active")).toBe(true);
    expect(first.querySelectorAll(".typewriter-char-typed")).toHaveLength(0);
    expect(first.querySelectorAll("[data-resolved]")).toHaveLength(0);
    expect(sfx.holds).toEqual([]);

    stop();
    vi.useRealTimers();
    delete document.documentElement.dataset.flight;
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(first.querySelectorAll(".typewriter-char-typed")).toHaveLength(0);
    expect(sfx.holds).toEqual([]);
  });

  it("types a fragment held by a flight once it lands", async () => {
    const root = renderPage();
    mockReduced();
    mockFrames();
    mockObserver();
    document.documentElement.dataset.flight = "right";

    const stop = startHomeFragments();
    const first = Array.from(root.querySelectorAll<HTMLElement>("[data-home-fragment]")).find(
      (fragment) => !fragment.hidden,
    );
    if (!first) throw new Error("missing fragment");
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(first.querySelectorAll(".typewriter-char-typed")).toHaveLength(0);

    delete document.documentElement.dataset.flight;
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(first.querySelectorAll(".typewriter-char-typed").length).toBeGreaterThan(0);
    stop();
  });

  it.each(["revisit", "skipped"])("resolves fragments after a %s", (motion) => {
    vi.useFakeTimers();
    const root = renderPage();
    mockReduced();
    mockFrames();
    mockObserver();
    document.documentElement.dataset.motion = motion;

    startHomeFragments();
    vi.advanceTimersByTime(60);

    const glyphs = Array.from(root.querySelectorAll<HTMLElement>("[data-glyph]"));
    expect(glyphs.length).toBeGreaterThan(0);
    expect(glyphs.every((glyph) => glyph.dataset.resolved === undefined)).toBe(true);

    vi.advanceTimersByTime(HOME_RESOLVE_MS + resolveSpan(glyphs.length));
    expect(glyphs.every((glyph) => glyph.dataset.resolved !== undefined)).toBe(true);
    delete document.documentElement.dataset.motion;
  });

  it("shows every placed fragment under reduced motion", () => {
    const root = renderPage();
    mockReduced(true);
    mockFrames();
    mockObserver();

    startHomeFragments();

    const visible = Array.from(root.querySelectorAll<HTMLElement>("[data-home-fragment]")).filter(
      (fragment) => !fragment.hidden,
    );
    expect(visible).toHaveLength(3);
    for (const fragment of visible) {
      expect(fragment.style.opacity).toBe("1");
      expect(fragment.classList.contains("typewriter-active")).toBe(false);
    }
    expect(root.querySelector(".typewriter-char")).toBeNull();
  });

  it("completes typing when reduced motion turns on", () => {
    vi.useFakeTimers();
    const root = renderPage();
    const setReduced = mockReduced();
    mockFrames();
    mockObserver();

    startHomeFragments();

    const first = Array.from(root.querySelectorAll<HTMLElement>("[data-home-fragment]")).find(
      (fragment) => !fragment.hidden,
    );
    if (!first) throw new Error("missing fragment");

    vi.advanceTimersByTime(20);
    expect(first.querySelectorAll(".typewriter-char-typed").length).toBeLessThan(
      first.querySelectorAll(".typewriter-char").length,
    );

    setReduced(true);

    expect(first.querySelectorAll(".typewriter-char")).toHaveLength(10);
    expect(first.querySelectorAll(".typewriter-char-typed")).toHaveLength(10);
  });

  it("types a title's fragments one at a time, 6s after each settles, and stops at three", () => {
    vi.useFakeTimers();
    const root = renderPage();
    mockReduced();
    mockFrames();
    mockObserver();

    startHomeFragments();

    const fragments = Array.from(root.querySelectorAll<HTMLElement>("[data-home-fragment]"));
    const shown = () => fragments.filter((fragment) => !fragment.hidden);
    const settleOf = (fragment: HTMLElement) => {
      let elapsed = 0;
      const glyphs = () => Array.from(fragment.querySelectorAll<HTMLElement>("[data-glyph]"));
      while (
        glyphs().length === 0 ||
        glyphs().some((glyph) => glyph.dataset.resolved === undefined)
      ) {
        vi.advanceTimersByTime(1);
        elapsed += 1;
      }
      return elapsed;
    };

    vi.advanceTimersByTime(12000);
    expect(shown()).toHaveLength(3);

    const title = document.querySelector<HTMLElement>('[data-title][data-wash="ember"]');
    if (!title) throw new Error("missing title");
    title.dispatchEvent(new Event("pointerenter"));

    expect(shown()).toEqual([]);
    vi.advanceTimersByTime(DEFAULT_RUNTIME.topicDelay - 1);
    expect(shown()).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(shown()).toEqual([fragments[0]]);

    for (const index of [1, 2]) {
      expect(settleOf(fragments[index - 1]!)).toBeGreaterThan(resolveSpan(9));
      vi.advanceTimersByTime(DEFAULT_RUNTIME.topicHold - 1);
      expect(shown()).toEqual(fragments.slice(0, index));
      vi.advanceTimersByTime(1);
      expect(shown()).toEqual(fragments.slice(0, index + 1));
    }

    settleOf(fragments[2]!);
    vi.advanceTimersByTime(60000);
    expect(shown()).toEqual([fragments[0], fragments[1], fragments[2]]);

    title.dispatchEvent(new Event("pointerleave"));
    expect(shown()).toHaveLength(1);
  });

  it("ignores title hovers after teardown", () => {
    vi.useFakeTimers();
    const root = renderPage();
    mockReduced();
    mockFrames();
    mockObserver();

    const stop = startHomeFragments();
    const title = document.querySelector<HTMLElement>('[data-title][data-wash="ember"]');
    if (!title) throw new Error("missing title");
    title.dispatchEvent(new Event("pointerenter"));
    vi.advanceTimersByTime(12000);
    const shown = () =>
      Array.from(root.querySelectorAll<HTMLElement>("[data-home-fragment]")).filter(
        (fragment) => !fragment.hidden,
      );
    const before = shown();

    stop();
    sfx.holds.length = 0;
    title.dispatchEvent(new Event("pointerleave"));
    title.dispatchEvent(new Event("pointerenter"));
    vi.advanceTimersByTime(60000);

    expect(shown()).toEqual(before);
    expect(sfx.holds).not.toContain("typewriter");
  });

  it("places a title's fragments on hover under reduced motion", () => {
    const root = renderPage();
    mockReduced(true);
    mockFrames();
    mockObserver();

    startHomeFragments();

    const title = document.querySelector<HTMLElement>('[data-title][data-wash="ember"]');
    if (!title) throw new Error("missing title");
    title.dispatchEvent(new Event("pointerenter"));

    const fragments = Array.from(root.querySelectorAll<HTMLElement>("[data-home-fragment]"));
    const shown = fragments.filter((fragment) => !fragment.hidden);
    expect(shown).toEqual([fragments[0], fragments[1], fragments[2], fragments[3]]);
    for (const fragment of shown) expect(fragment.style.opacity).toBe("1");
    expect(root.querySelector(".typewriter-char")).toBeNull();
  });

  it("drops a restored title focus when the pointer enters another title", () => {
    renderPage();
    mockReduced(true);
    mockFrames();
    mockObserver();

    startHomeFragments();

    const ember = document.querySelector<HTMLElement>('[data-title][data-wash="ember"]');
    const gray = document.querySelector<HTMLElement>('[data-title][data-wash="gray"]');
    const focused = ember?.querySelector<HTMLAnchorElement>("a");
    if (!ember || !gray || !focused) throw new Error("missing titles");
    focused.focus();
    expect(document.activeElement).toBe(focused);

    gray.dispatchEvent(new Event("pointerenter"));

    expect(document.activeElement).not.toBe(focused);
  });

  it("keeps a title's focus when the pointer enters that title", () => {
    renderPage();
    mockReduced(true);
    mockFrames();
    mockObserver();

    startHomeFragments();

    const ember = document.querySelector<HTMLElement>('[data-title][data-wash="ember"]');
    const focused = ember?.querySelector<HTMLAnchorElement>("a");
    if (!ember || !focused) throw new Error("missing title");
    focused.focus();

    ember.dispatchEvent(new Event("pointerenter"));

    expect(document.activeElement).toBe(focused);
  });

  it("shows nothing when the layer has no size", () => {
    const root = renderPage();
    vi.spyOn(root, "getBoundingClientRect").mockReturnValue(rect(0, 0, 0, 0));
    mockReduced();
    mockFrames();
    mockObserver();

    startHomeFragments();

    for (const fragment of root.querySelectorAll<HTMLElement>("[data-home-fragment]")) {
      expect(fragment.hidden).toBe(true);
    }
  });

  it("does nothing without the layer", () => {
    mockReduced();
    mockFrames();
    mockObserver();

    expect(() => startHomeFragments()).not.toThrow();
  });
});
