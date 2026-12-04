import { startReveal } from "@lib/reveal";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

function fakeElement() {
  const classes = new Set<string>();
  return {
    classList: {
      add: (name: string) => {
        classes.add(name);
      },
      contains: (name: string) => classes.has(name),
    },
  };
}

type Fake = ReturnType<typeof fakeElement>;

let flying = false;
let landed: (() => void) | undefined;

function root() {
  return { hasAttribute: (name: string) => name === "data-flight" && flying };
}

class FakeMutationObserver {
  constructor(callback: () => void) {
    landed = () => {
      flying = false;
      callback();
    };
  }
  observe() {}
  disconnect() {}
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function foldCandidate() {
  return {
    ...fakeElement(),
    dataset: { fold: "" },
    parentElement: null,
    getBoundingClientRect: () => ({ top: 1200, bottom: 1400 }),
    getAnimations: () => [{ animationName: "fadeUpFade" }],
  };
}

function foldDocument(candidate: ReturnType<typeof foldCandidate>, extra: object = {}) {
  const selectors: string[] = [];
  vi.stubGlobal("document", {
    documentElement: root(),
    defaultView: {
      innerHeight: 900,
      getComputedStyle: () => ({ overflowY: "visible", translate: "none" }),
    },
    querySelectorAll: (selector: string) => {
      selectors.push(selector);
      if (selector === '[data-fold=""]') return candidate.dataset.fold === "" ? [candidate] : [];
      return candidate.dataset.fold === "below" ? [candidate] : [];
    },
    ...extra,
  });
  vi.stubGlobal("window", {});
  return selectors;
}

afterEach(() => {
  vi.unstubAllGlobals();
  flying = false;
  landed = undefined;
});

describe("startReveal during a flight", () => {
  it("reveals nothing until the flight lands", async () => {
    const element = fakeElement();
    flying = true;
    vi.stubGlobal("MutationObserver", FakeMutationObserver);
    vi.stubGlobal("document", { querySelectorAll: () => [element], documentElement: root() });
    vi.stubGlobal("window", {});

    startReveal();
    await settle();
    expect(element.classList.contains("is-revealed")).toBe(false);

    landed?.();
    expect(element.classList.contains("is-revealed")).toBe(true);
  });
});

describe("startReveal with fold candidates", () => {
  it("settles the fold before it gathers what to observe", async () => {
    const below = foldCandidate();
    const selectors = foldDocument(below);

    startReveal();
    await settle();

    expect(selectors[0]).toBe('[data-fold=""]');
    expect(below.dataset.fold).toBe("revealed");
  });

  it("waits for the fonts before it measures the fold", async () => {
    const below = foldCandidate();
    const fonts: { loaded?: () => void } = {};
    const ready = new Promise<void>((resolve) => {
      fonts.loaded = resolve;
    });
    foldDocument(below, { fonts: { ready } });

    startReveal();
    await settle();
    expect(below.dataset.fold).toBe("");

    fonts.loaded?.();
    await settle();
    expect(below.dataset.fold).toBe("revealed");
  });

  it("measures nothing once stopped before the fonts load", async () => {
    const below = foldCandidate();
    const fonts: { loaded?: () => void } = {};
    const ready = new Promise<void>((resolve) => {
      fonts.loaded = resolve;
    });
    foldDocument(below, { fonts: { ready } });

    const stop = startReveal();
    stop();
    fonts.loaded?.();
    await settle();

    expect(below.dataset.fold).toBe("");
  });
});

describe("startReveal without IntersectionObserver", () => {
  it("reveals every match at once", async () => {
    const first = fakeElement();
    const second = fakeElement();
    vi.stubGlobal("document", { querySelectorAll: () => [first, second], documentElement: root() });
    vi.stubGlobal("window", {});

    startReveal();
    await settle();

    expect(first.classList.contains("is-revealed")).toBe(true);
    expect(second.classList.contains("is-revealed")).toBe(true);
  });
});

describe("startReveal with IntersectionObserver", () => {
  type Entry = { isIntersecting: boolean; target: Target };
  type Target = Fake & { dataset?: { fold: string } };

  function setup(extra: Target[] = []) {
    const first = fakeElement();
    const second = fakeElement();
    const observers: FakeObserver[] = [];
    class FakeObserver {
      observed: Target[] = [];
      unobserved: Target[] = [];
      next: (entries: Entry[]) => void;
      init: IntersectionObserverInit | undefined;
      constructor(next: (entries: Entry[]) => void, init?: IntersectionObserverInit) {
        this.next = next;
        this.init = init;
        observers.push(this);
      }
      observe(target: Target) {
        this.observed.push(target);
      }
      unobserve(target: Target) {
        this.unobserved.push(target);
      }
    }
    vi.stubGlobal("document", {
      querySelectorAll: () => [first, second, ...extra],
      documentElement: root(),
    });
    vi.stubGlobal("window", { IntersectionObserver: FakeObserver });
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    const watching = (target: Target) => observers.find((o) => o.observed.includes(target));
    return {
      first,
      second,
      watching,
      fire: (entries: Entry[]) => {
        for (const entry of entries) watching(entry.target)?.next([entry]);
      },
    };
  }

  it("observes the reveal utilities with the reveal margin and threshold", async () => {
    const harness = setup();

    startReveal();
    await settle();

    expect(harness.watching(harness.first)?.init).toEqual({
      rootMargin: "0px 0px 10% 0px",
      threshold: 0.4,
    });
    expect(harness.watching(harness.second)).toBe(harness.watching(harness.first));
  });

  it("reveals a below-fold candidate as soon as any of it shows", async () => {
    const candidate = { ...fakeElement(), dataset: { fold: "below" } };
    const harness = setup([candidate]);

    startReveal();
    await settle();

    expect(harness.watching(candidate)?.init).toEqual({
      rootMargin: "0px 0px 10% 0px",
      threshold: 0,
    });

    harness.fire([{ isIntersecting: true, target: candidate }]);

    expect(candidate.dataset.fold).toBe("revealed");
    expect(candidate.classList.contains("is-revealed")).toBe(false);
  });

  it("reveals once on first intersection and ignores the rest", async () => {
    const harness = setup();

    startReveal();
    await settle();
    harness.fire([{ isIntersecting: false, target: harness.second }]);

    expect(harness.second.classList.contains("is-revealed")).toBe(false);

    harness.fire([{ isIntersecting: true, target: harness.first }]);

    expect(harness.first.classList.contains("is-revealed")).toBe(true);
    expect(harness.watching(harness.first)?.unobserved).toEqual([harness.first]);
  });
});
