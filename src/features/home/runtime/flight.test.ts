// @vitest-environment happy-dom
import { flightFrame, flightRoute, sphereBounds, startFlight } from "@features/home/runtime/flight";
import {
  cardKeyframes,
  focalPixels,
  frameAt,
  panRoute,
  sectionCentre,
  sidewaysRoute,
} from "@features/home/runtime/flight-path";
import { recordVisit, startRootState } from "@lib/root-state";
import { sectionPaths } from "@lib/site-nav";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const sfx = vi.hoisted(() => ({ playSfx: vi.fn(), wakeSfx: vi.fn() }));

vi.mock("@lib/sfx", () => sfx);

const SITE = "https://m4t.tf";
const url = (path: string) => new URL(path, SITE);
const ahead = sectionCentre();
const SUPPLEMENTARY_PATHS = ["/about", "/cv", "/contact", "/privacy", "/developers"];
const viewport = { width: 1920, height: 1080 };
const sideways = (direction: "right" | "left") =>
  sidewaysRoute(direction, viewport.width, viewport.height);
const centreOf = (index: number) => sectionCentre(index / sectionPaths.length);
const turnOf = (path: string) => centreOf(sectionPaths.indexOf(path));
const pan = (from: string, to: string) =>
  panRoute(turnOf(from), turnOf(to), viewport.width, viewport.height);
const SECTION_PLACES = [
  ["/blog", "/blog"],
  ["/blog/design", "/blog"],
  ["/posts/hello", "/blog"],
  ["/projects", "/projects"],
  ["/photography", "/photography"],
  ["/vignettes", "/vignettes"],
  ["/vignettes/first", "/vignettes"],
  ["/graphics", "/graphics"],
  ["/music", "/music"],
] as const;

class FakeViewTransition {
  resolveReady = () => {};
  rejectReady: (reason: unknown) => void = () => {};
  resolveFinished = () => {};
  ready = new Promise<void>((resolve, reject) => {
    this.resolveReady = resolve;
    this.rejectReady = reject;
  });
  finished = new Promise<void>((resolve) => {
    this.resolveFinished = resolve;
  });
  skipTransition = vi.fn(() => {
    this.rejectReady(new Error("skipped"));
    this.resolveFinished();
  });
}

class FakeCard {
  currentTime = 0;
  resolveReady = () => {};
  rejectReady: (reason: unknown) => void = () => {};
  ready = new Promise<void>((resolve, reject) => {
    this.resolveReady = resolve;
    this.rejectReady = reject;
  });
  cancel = vi.fn(() => this.rejectReady(new Error("cancelled")));
  pause = vi.fn();
  finish = vi.fn();

  constructor() {
    this.ready.catch(() => {});
  }
}

const route = (from: string, to: string, reducedMotion = false) =>
  flightRoute({ from: url(from), to: url(to), reducedMotion, viewport });

describe("flightRoute", () => {
  it("flies forward from the homepage into every section's sphere, whatever the link", () => {
    for (const [path, section] of SECTION_PLACES) {
      expect(route("/", path)).toEqual({ direction: "forward", section: turnOf(section) });
    }
  });

  it("flies back home from every section place, from that section's sphere", () => {
    for (const [path, section] of SECTION_PLACES) {
      expect(route(path, "/")).toEqual({ direction: "back", section: turnOf(section) });
      expect(route(`${path}/`, "/")).toEqual({ direction: "back", section: turnOf(section) });
    }
  });

  it("flies a page with no place back home from straight ahead", () => {
    for (const path of ["/postscript", "/about/nothing", "/posts"]) {
      expect(route(path, "/")).toEqual({ direction: "back", section: ahead });
    }
  });

  it("flies between a section page and its subpage straight ahead, forward and back", () => {
    for (const parent of ["/blog", "/blog/design"]) {
      expect(route(parent, "/posts/hello")).toEqual({ direction: "forward", section: ahead });
      expect(route("/posts/hello", parent)).toEqual({ direction: "back", section: ahead });
    }
  });

  it("keeps the root fade within one section at one level", () => {
    for (const [from, to] of [
      ["/blog", "/blog/design"],
      ["/blog/design", "/blog"],
      ["/blog/design", "/blog/code"],
      ["/vignettes", "/vignettes/first"],
      ["/vignettes/first", "/vignettes/second"],
      ["/posts/hello", "/posts/world"],
    ] as const) {
      expect(route(from, to)).toBeUndefined();
    }
  });

  it("pans between sections at any level, the reverse along the negated heading", () => {
    for (const [from, fromSection] of SECTION_PLACES) {
      for (const [to, toSection] of SECTION_PLACES) {
        if (fromSection === toSection) continue;
        expect(route(from, to)).toEqual(pan(fromSection, toSection));
      }
    }
    const there = pan("/blog", "/photography");
    const back = pan("/photography", "/blog");
    expect(there.direction).toBe("pan");
    expect(back.destination[0]).toBeCloseTo(-there.destination[0], 10);
    expect(back.destination[1]).toBeCloseTo(-there.destination[1], 10);
  });

  it("flies right from any place to a supplementary page", () => {
    for (const to of SUPPLEMENTARY_PATHS) {
      for (const from of ["/", "/blog", "/posts/hello", "/vignettes/first", "/postscript"]) {
        expect(route(from, to)).toEqual(sideways("right"));
        expect(route(from, `${to}/`)).toEqual(sideways("right"));
      }
      expect(route(to, `${to}/`)).toBeUndefined();
    }
  });

  it("flies between supplementary pages right to a later one and left to an earlier one", () => {
    for (const [i, from] of SUPPLEMENTARY_PATHS.entries()) {
      for (const [j, to] of SUPPLEMENTARY_PATHS.entries()) {
        if (i === j) continue;
        expect(route(from, to)).toEqual(sideways(j > i ? "right" : "left"));
      }
    }
    expect(route("/about", "/cv")).toEqual(sideways("right"));
    expect(route("/cv", "/about")).toEqual(sideways("left"));
  });

  it("flies left from a supplementary page to anything else, the CV home included", () => {
    for (const from of SUPPLEMENTARY_PATHS) {
      for (const to of ["/", "/postscript", ...SECTION_PLACES.map(([path]) => path)]) {
        expect(route(from, to)).toEqual(sideways("left"));
      }
    }
    expect(route("/cv", "/")).toEqual(sideways("left"));
  });

  it("keeps the root fade from a page with no place to a section", () => {
    expect(route("/postscript", "/blog")).toBeUndefined();
    expect(route("/postscript", "/posts/hello")).toBeUndefined();
    expect(route("/", "/")).toBeUndefined();
  });

  it("declines under reduced motion and across origins", () => {
    expect(route("/", "/blog", true)).toBeUndefined();
    expect(route("/music", "/", true)).toBeUndefined();
    expect(route("/blog", "/music", true)).toBeUndefined();
    expect(route("/", "/about", true)).toBeUndefined();
    expect(
      flightRoute({
        from: url("/music"),
        to: new URL("https://example.com/"),
        reducedMotion: false,
        viewport,
      }),
    ).toBeUndefined();
  });
});

describe("startFlight", () => {
  const html = () => document.documentElement;
  const view = () => document.defaultView as Window & typeof globalThis;
  let animate: ReturnType<typeof vi.fn>;
  let cards: FakeCard[];
  let reduced = false;
  let destination = url("/");
  let clock = 0;
  let frames: FrameRequestCallback[] = [];

  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  function advance(ms: number) {
    clock += ms;
    const due = frames;
    frames = [];
    for (const frame of due) frame(clock);
  }

  function prepare(from: string, to: string) {
    const navigation = new AbortController();
    destination = url(to);
    document.dispatchEvent(
      Object.assign(new Event("astro:before-preparation"), {
        from: url(from),
        to: url(to),
        signal: navigation.signal,
      }),
    );
    document.dispatchEvent(new Event("astro:after-preparation"));
    return navigation.signal;
  }

  function beforeSwap(signal: AbortSignal, viewTransition: unknown) {
    const newDocument = document.implementation.createHTMLDocument();
    document.dispatchEvent(
      Object.assign(new Event("astro:before-swap"), {
        newDocument,
        to: destination,
        signal,
        viewTransition,
      }),
    );
    return newDocument;
  }

  function afterSwap(newDocument: Document) {
    const { motion } = newDocument.documentElement.dataset;
    if (motion) html().dataset.motion = motion;
    else delete html().dataset.motion;
    document.dispatchEvent(new Event("astro:after-swap"));
  }

  function swap(signal: AbortSignal, viewTransition: unknown) {
    const newDocument = beforeSwap(signal, viewTransition);
    afterSwap(newDocument);
    return newDocument;
  }

  function expectLanded() {
    expect(html().dataset.flight).toBeUndefined();
    expect(html().style.getPropertyValue("--flight-old-top")).toBe("");
    expect(html().style.getPropertyValue("--flight-new-top")).toBe("");
    expect(html().style.getPropertyValue("--flight-centre")).toBe("");
    expect(html().style.getPropertyValue("--flight-bottom")).toBe("");
    expect(flightFrame()).toBeUndefined();
  }

  beforeAll(() => {
    startFlight();
    startRootState();
  });

  beforeEach(() => {
    sessionStorage.clear();
    delete html().dataset.motion;
    reduced = false;
    sfx.playSfx.mockClear();
    sfx.wakeSfx.mockClear();
    cards = [];
    animate = vi.fn(() => {
      const card = new FakeCard();
      cards.push(card);
      return card;
    });
    html().animate = animate as unknown as HTMLElement["animate"];
    clock = 0;
    frames = [];
    Object.defineProperty(document, "timeline", {
      configurable: true,
      value: {
        get currentTime() {
          return clock;
        },
      },
    });
    Object.assign(view(), {
      ViewTransition: FakeViewTransition,
      matchMedia: () => ({ matches: reduced }),
      requestAnimationFrame: (frame: FrameRequestCallback) => frames.push(frame),
    });
    Object.assign(document, { startViewTransition: () => new FakeViewTransition() });
  });

  afterEach(() => {
    prepare("/", "/");
  });

  it("flies forward, plays both cards on ready and clears everything once finished", async () => {
    const signal = prepare("/", "/photography");

    expect(html().dataset.flight).toBe("forward");
    expect(flightFrame()).toBeUndefined();

    const transition = new FakeViewTransition();
    const newDocument = swap(signal, transition);

    expect(newDocument.documentElement.dataset.flight).toBe("forward");
    expect(html().style.getPropertyValue("--flight-new-top")).toBe("0px");

    transition.resolveReady();
    await settle();

    expect(animate).toHaveBeenCalledTimes(2);
    expect(animate.mock.calls.map(([, options]) => options.pseudoElement)).toEqual([
      "::view-transition-old(flight-card)",
      "::view-transition-new(flight-card)",
    ]);
    expect(flightFrame()?.leaving.opacity).toBe(1);

    transition.resolveFinished();
    await settle();

    expectLanded();
    for (const card of cards) expect(card.cancel).toHaveBeenCalled();
  });

  it("wakes the sound when a flight is planned and plays it once the first card is ready", async () => {
    for (const [from, to] of [
      ["/", "/music"],
      ["/music", "/"],
    ] as const) {
      cards = [];
      sfx.playSfx.mockClear();
      sfx.wakeSfx.mockClear();
      const transition = new FakeViewTransition();
      const signal = prepare(from, to);

      expect(sfx.wakeSfx).toHaveBeenCalledTimes(1);

      swap(signal, transition);

      expect(sfx.playSfx).not.toHaveBeenCalled();

      transition.resolveReady();
      await settle();

      expect(cards).toHaveLength(2);
      expect(sfx.playSfx).not.toHaveBeenCalled();

      cards[0]?.resolveReady();
      await settle();

      expect(sfx.playSfx.mock.calls).toEqual([["flight"]]);
    }
  });

  it.each([
    ["while its cards are pending", false],
    ["just as its first card is ready", true],
  ])("stays silent when a flight is interrupted %s", async (_moment, ready) => {
    const transition = new FakeViewTransition();
    swap(prepare("/", "/blog"), transition);
    transition.resolveReady();
    await settle();

    if (ready) cards[0]?.resolveReady();
    prepare("/blog", "/");
    await settle();

    expect(cards[0]?.cancel).toHaveBeenCalled();
    expect(sfx.playSfx).not.toHaveBeenCalled();
  });

  it("measures the old card once the flight's styles have settled a collapsing menu", () => {
    document.body.innerHTML = "<main></main>";
    const main = document.querySelector("main") as HTMLElement;
    main.getBoundingClientRect = () => new DOMRect(0, html().dataset.flight ? 14 : 200, 0, 0);
    swap(prepare("/blog", "/about"), new FakeViewTransition());

    expect(html().style.getPropertyValue("--flight-old-top")).toBe("14px");
  });

  it("centres the cards on the sphere's canvas, not the layout viewport", async () => {
    document.body.innerHTML = "<canvas data-sphere-grid></canvas><main></main>";
    const canvas = document.querySelector("canvas") as HTMLCanvasElement;
    canvas.getBoundingClientRect = () => new DOMRect(0, 0, 390, 664);
    Object.assign(view(), { innerWidth: 390, innerHeight: 844 });
    const transition = new FakeViewTransition();
    swap(prepare("/", "/about"), transition);

    expect(html().style.getPropertyValue("--flight-centre")).toBe("332px");
    expect(html().style.getPropertyValue("--flight-bottom")).toBe("664px");

    transition.resolveReady();
    await settle();

    const [keyframes] = animate.mock.calls[1] as [Keyframe[]];
    const canvasRoute = sidewaysRoute("right", 390, 664);
    expect(keyframes).toEqual(cardKeyframes(canvasRoute, "arriving", focalPixels(390, 664)));
  });

  it("steps both cards on the frame clock the sphere reads, then finishes them", async () => {
    const transition = new FakeViewTransition();
    swap(prepare("/", "/blog"), transition);
    clock = 5000;
    transition.resolveReady();
    await settle();

    for (const card of cards) expect(card.pause).toHaveBeenCalled();
    advance(0);
    advance(450);

    expect(cards.map((card) => card.currentTime)).toEqual([450, 450]);
    expect(flightFrame()).toEqual(frameAt({ direction: "forward", section: centreOf(0) }, 0.5));

    advance(600);

    for (const card of cards) expect(card.finish).toHaveBeenCalledTimes(1);
    expect(frames).toHaveLength(0);
    expect(flightFrame()).toEqual(frameAt({ direction: "forward", section: centreOf(0) }, 1));
  });

  it("launches the cards on the first frame after ready, not the stale clock ready sees", async () => {
    const transition = new FakeViewTransition();
    swap(prepare("/", "/blog"), transition);
    clock = 5000;
    transition.resolveReady();
    await settle();

    advance(400);

    expect(cards.map((card) => card.currentTime)).toEqual([0, 0]);
    expect(flightFrame()).toEqual(frameAt({ direction: "forward", section: centreOf(0) }, 0));

    advance(450);

    expect(cards.map((card) => card.currentTime)).toEqual([450, 450]);
  });

  it("falls back to the window when the sphere's canvas has no box", () => {
    document.body.innerHTML = "<main></main>";
    Object.assign(view(), { innerWidth: 390, innerHeight: 844 });

    expect(sphereBounds(document)).toEqual({ width: 390, height: 844, centre: 422, bottom: 844 });
  });

  it("marks a flight back home on both documents", () => {
    const signal = prepare("/posts/hello", "/");
    expect(html().dataset.flight).toBe("back");
    expect(swap(signal, new FakeViewTransition()).documentElement.dataset.flight).toBe("back");
  });

  it("sets nothing for a navigation outside its scope", () => {
    const signal = prepare("/postscript", "/blog");
    const newDocument = swap(signal, new FakeViewTransition());

    expect(newDocument.documentElement.dataset.flight).toBeUndefined();
    expect(sfx.wakeSfx).not.toHaveBeenCalled();
    expectLanded();
  });

  it("flies sideways with the fog left to the sphere and the destination's entrance kept", async () => {
    document.body.innerHTML = "<div data-grid></div><main></main>";
    const animateBackdrop = vi.fn();
    const backdrop = document.querySelector("[data-grid]") as HTMLElement;
    backdrop.animate = animateBackdrop as unknown as Element["animate"];
    const transition = new FakeViewTransition();
    const newDocument = swap(prepare("/blog", "/about"), transition);

    expect(newDocument.documentElement.dataset.flight).toBe("right");
    expect(newDocument.documentElement.dataset.motion).toBeUndefined();

    transition.resolveReady();
    await settle();

    expect(animate.mock.calls.map(([, options]) => options.duration)).toEqual([1400, 1400]);
    expect(cards).toHaveLength(2);
    expect(animateBackdrop).not.toHaveBeenCalled();
    expect(backdrop.style.getPropertyValue("--depth-fog")).toBe("");
    expect(flightFrame()?.fog).toBe(0.3);
    advance(0);
    advance(700);
    expect(flightFrame()).toEqual(
      frameAt(sidewaysRoute("right", view().innerWidth, view().innerHeight), 700 / 1400),
    );
    expect(flightFrame()?.fog).toBeCloseTo(1, 10);
    cards[0]?.resolveReady();
    await settle();
    expect(sfx.playSfx.mock.calls).toEqual([["flight"]]);

    transition.resolveFinished();
    await settle();

    expect(animateBackdrop).not.toHaveBeenCalled();
    expectLanded();
  });

  it("keeps the homepage's entrance on a first visit by a sideways flight or a flight back", () => {
    const left = swap(prepare("/about", "/"), new FakeViewTransition());

    expect(left.documentElement.dataset.flight).toBe("left");
    expect(left.documentElement.dataset.motion).toBeUndefined();
    expect(recordVisit("/")).toBe(true);

    sessionStorage.clear();
    const back = swap(prepare("/blog", "/"), new FakeViewTransition());

    expect(back.documentElement.dataset.flight).toBe("back");
    expect(back.documentElement.dataset.motion).toBeUndefined();
  });

  it("pans between sections over 1400ms with the destination's entrance kept", async () => {
    const transition = new FakeViewTransition();
    const newDocument = swap(prepare("/blog", "/photography"), transition);

    expect(html().dataset.flight).toBe("pan");
    expect(newDocument.documentElement.dataset.flight).toBe("pan");
    expect(newDocument.documentElement.dataset.motion).toBeUndefined();

    transition.resolveReady();
    await settle();

    expect(animate.mock.calls.map(([, options]) => options.duration)).toEqual([1400, 1400]);
    advance(0);
    advance(700);
    const panned = panRoute(
      turnOf("/blog"),
      turnOf("/photography"),
      view().innerWidth,
      view().innerHeight,
    );
    expect(flightFrame()).toEqual(frameAt(panned, 0.5));
    expect(flightFrame()?.leaving.opacity).toBe(1);
    expect(flightFrame()?.arriving.opacity).toBe(1);
  });

  it("flies between supplementary pages by their order, skipping only a revisit's entrance", () => {
    recordVisit("/contact");
    for (const [from, to, direction, motion] of [
      ["/about", "/cv", "right", undefined],
      ["/developers", "/contact", "left", "revisit"],
    ] as const) {
      const newDocument = swap(prepare(from, to), new FakeViewTransition());

      expect(html().dataset.flight).toBe(direction);
      expect(newDocument.documentElement.dataset.flight).toBe(direction);
      expect(newDocument.documentElement.dataset.motion).toBe(motion);
    }
  });

  it("keeps the entrance on a flight from Blog into a post", () => {
    const newDocument = swap(prepare("/blog", "/posts/hello"), new FakeViewTransition());

    expect(newDocument.documentElement.dataset.flight).toBe("forward");
    expect(newDocument.documentElement.dataset.motion).toBeUndefined();
  });

  it("records the visit and keeps the entrance for the landing", () => {
    const newDocument = beforeSwap(prepare("/blog", "/about"), new FakeViewTransition());

    expect(recordVisit("/about")).toBe(true);
    expect(newDocument.documentElement.dataset.motion).toBeUndefined();
    expect(newDocument.documentElement.dataset.flight).toBe("right");
  });

  it("lands at once with the entrance kept when the transition was skipped before the swap", async () => {
    const transition = new FakeViewTransition();
    transition.rejectReady(new Error("hidden"));
    const newDocument = beforeSwap(prepare("/blog", "/about"), transition);
    await Promise.resolve();
    afterSwap(newDocument);

    expect(newDocument.documentElement.dataset.motion).toBeUndefined();
    expect(newDocument.documentElement.dataset.flight).toBeUndefined();
    expectLanded();
  });

  it("lands at once with the homepage's entrance kept when the flight fails after the swap", async () => {
    const transition = new FakeViewTransition();
    swap(prepare("/about", "/"), transition);
    document.body.innerHTML = `<span data-title><span data-glyph="B">B</span></span>`;
    expect(html().dataset.flight).toBe("left");
    transition.rejectReady(new Error("resized"));
    await settle();

    expect(html().dataset.motion).toBeUndefined();
    expect(document.querySelector("[data-glyph]")?.hasAttribute("data-resolved")).toBe(false);
    expectLanded();
  });

  it("keeps a revisit the visit history gave when the flight fails", async () => {
    recordVisit("/about");
    const early = new FakeViewTransition();
    early.rejectReady(new Error("hidden"));
    const newDocument = beforeSwap(prepare("/blog", "/about"), early);
    await settle();
    expect(newDocument.documentElement.dataset.motion).toBe("revisit");

    const late = new FakeViewTransition();
    swap(prepare("/blog", "/about"), late);
    late.rejectReady(new Error("resized"));
    await settle();
    expect(html().dataset.motion).toBe("revisit");
  });

  it("keeps a skip pressed before the flight fails", async () => {
    const transition = new FakeViewTransition();
    swap(prepare("/blog", "/about"), transition);
    html().dataset.motion = "skipped";
    transition.rejectReady(new Error("resized"));
    await settle();

    expect(html().dataset.motion).toBe("skipped");
    expectLanded();
  });

  it("keeps a newer navigation's flight and revisit when an older flight fails", async () => {
    recordVisit("/contact");
    const stale = new FakeViewTransition();
    stale.skipTransition = vi.fn();
    swap(prepare("/blog", "/about"), stale);
    swap(prepare("/about", "/contact"), new FakeViewTransition());
    stale.rejectReady(new Error("skipped"));
    await settle();

    expect(html().dataset.motion).toBe("revisit");
    expect(html().dataset.flight).toBe("right");
  });

  it("does not touch entrances when a sideways navigation cannot fly", () => {
    const newDocument = swap(prepare("/blog", "/about"), {});

    expect(newDocument.documentElement.dataset.motion).toBeUndefined();
    expectLanded();
  });

  it("does not fly without native view transitions", async () => {
    Object.assign(document, { startViewTransition: undefined });
    const signal = prepare("/", "/music");

    expect(html().dataset.flight).toBeUndefined();

    const transition = new FakeViewTransition();
    swap(signal, transition);
    transition.resolveReady();
    await settle();

    expect(animate).not.toHaveBeenCalled();
    expectLanded();
  });

  it("does not fly under reduced motion", () => {
    reduced = true;
    prepare("/", "/music");
    expect(html().dataset.flight).toBeUndefined();
    expect(sfx.wakeSfx).not.toHaveBeenCalled();
  });

  it("lands at once when the router simulates the transition, as on a swipe back", async () => {
    const signal = prepare("/music", "/");
    const settlers = { finish: () => {}, ready: () => {} };
    const simulated = {
      ready: new Promise<void>((resolve) => {
        settlers.ready = resolve;
      }),
      finished: new Promise<void>((resolve) => {
        settlers.finish = resolve;
      }),
      skipTransition: () => {},
    };
    const newDocument = swap(signal, simulated);
    settlers.finish();
    await settle();
    settlers.ready();
    await settle();

    expect(newDocument.documentElement.dataset.flight).toBeUndefined();
    expect(animate).not.toHaveBeenCalled();
    expectLanded();
  });

  it("skips a running flight before an interrupting navigation clears it", async () => {
    const first = new FakeViewTransition();
    swap(prepare("/", "/blog"), first);
    first.resolveReady();
    await settle();

    const signal = prepare("/blog", "/");

    expect(first.skipTransition).toHaveBeenCalled();
    for (const card of cards) expect(card.cancel).toHaveBeenCalled();
    expect(html().dataset.flight).toBe("back");

    const second = new FakeViewTransition();
    swap(signal, second);
    await settle();

    expect(html().dataset.flight).toBe("back");
    expect(html().style.getPropertyValue("--flight-new-top")).toBe("0px");
  });

  it("never lets a stale ready or swap touch the navigation that replaced it", async () => {
    const stale = new FakeViewTransition();
    stale.skipTransition = vi.fn();
    const staleSignal = prepare("/", "/blog");
    swap(staleSignal, stale);

    const signal = prepare("/blog", "/");
    const staleDocument = swap(staleSignal, new FakeViewTransition());
    stale.resolveReady();
    stale.resolveFinished();
    await settle();

    expect(animate).not.toHaveBeenCalled();
    expect(staleDocument.documentElement.dataset.flight).toBeUndefined();
    expect(html().dataset.flight).toBe("back");
    expect(flightFrame()).toBeUndefined();

    const current = new FakeViewTransition();
    swap(signal, current);
    current.resolveReady();
    await settle();

    expect(animate).toHaveBeenCalledTimes(2);
    expect(flightFrame()?.leaving.opacity).toBe(1);
  });
});
