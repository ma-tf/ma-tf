// @vitest-environment happy-dom
import type { Vec3 } from "@features/home/runtime/sphere-geometry";

import {
  flightFrame,
  flightRoute,
  positionOf,
  sphereBounds,
  startFlight,
} from "@features/home/runtime/flight";
import {
  cardKeyframes,
  focalPixels,
  frameAt,
  sidewaysSpacing,
} from "@features/home/runtime/flight-path";
import { recordVisit, startRootState } from "@lib/root-state";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const sfx = vi.hoisted(() => ({ playSfx: vi.fn(), wakeSfx: vi.fn() }));

vi.mock("@lib/sfx", () => sfx);

const SITE = "https://m4t.tf";
const url = (path: string) => new URL(path, SITE);
const SUPPLEMENTARY_PATHS = ["/about", "/cv", "/contact", "/privacy", "/developers"];
const SLOTS = [1, -1, 2, 3, 4];
const viewport = { width: 1920, height: 1080 };
const spacing = sidewaysSpacing(viewport);
const placed = (path: string): Vec3 => {
  const position = positionOf(path, viewport);
  if (!position) throw new Error(`${path} has no place`);
  return position;
};
const offsetOf = (from: string, to: string): Vec3 => {
  const [a, b] = [placed(from), placed(to)];
  return [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
};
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

const travelled = (journey: readonly string[]) =>
  journey
    .slice(1)
    .map((to, i): Vec3 => {
      const flight = route(journey[i] ?? to, to);
      return flight ? frameAt(flight, 1).leaving.camera : [0, 0, 0];
    })
    .reduce((sum, step) => [sum[0] + step[0], sum[1] + step[1], sum[2] + step[2]], [0, 0, 0]);

describe("positionOf", () => {
  it("puts the homepage at the origin and each section page on its section sphere", () => {
    expect(placed("/")).toEqual([0, 0, 0]);
    for (const [path, section] of SECTION_PLACES) {
      const [x, y, z] = placed(path);
      const [sx, sy, sz] = placed(section);
      expect([x, y]).toEqual([sx, sy]);
      expect(z).toBe(path.startsWith("/posts/") ? 2 * sz : sz);
      expect(sz).toBe(14);
    }
  });

  it("lines CV up left of the homepage and the other supplementary pages right", () => {
    for (const [i, path] of SUPPLEMENTARY_PATHS.entries()) {
      const [x, y, z] = placed(path);
      expect(x).toBeCloseTo((SLOTS[i] ?? 0) * spacing, 10);
      expect([y, z]).toEqual([0, 0]);
    }
  });

  it("gives a page with no place no position", () => {
    for (const path of ["/postscript", "/about/nothing", "/posts"]) {
      expect(positionOf(path, viewport)).toBeUndefined();
    }
  });
});

describe("flightRoute", () => {
  const shape = (from: string, to: string) => {
    const flight = route(from, to);
    return (
      flight && { direction: flight.direction, offset: flight.offset, passing: flight.passing }
    );
  };
  const expected = (direction: string, from: string, to: string, ...passing: string[]) => ({
    direction,
    offset: offsetOf(from, to),
    passing: passing.map((path) => offsetOf(from, path)),
  });
  const ROW = ["/about", "/contact", "/privacy", "/developers"];

  it("flies forward from the homepage to every section place, past Blog to a post", () => {
    for (const [path] of SECTION_PLACES) {
      const post = path.startsWith("/posts/");
      expect(shape("/", path)).toEqual(expected("forward", "/", path, ...(post ? ["/blog"] : [])));
    }
    expect(route("/", "/posts/hello")?.offset[2]).toBe(28);
  });

  it("flies back home from every section place, from where it sits", () => {
    for (const [path] of SECTION_PLACES) {
      const post = path.startsWith("/posts/");
      const back = expected("back", path, "/", ...(post ? ["/blog"] : []));
      expect(shape(path, "/")).toEqual(back);
      expect(shape(`${path}/`, "/")).toEqual(back);
    }
  });

  it("flies between a section page and its subpage one section depth, forward and back", () => {
    for (const parent of ["/blog", "/blog/design"]) {
      expect(route(parent, "/posts/hello")).toMatchObject({ direction: "forward", passing: [] });
      expect(route(parent, "/posts/hello")?.offset).toEqual([0, 0, 14]);
      expect(route("/posts/hello", parent)).toMatchObject({ direction: "back", passing: [] });
      expect(route("/posts/hello", parent)?.offset).toEqual([0, 0, -14]);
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

  it("pans straight across the ring between sections, out of and into a post through Blog", () => {
    const pairs = SECTION_PLACES.flatMap(([from, fromSection]) =>
      SECTION_PLACES.filter(([, toSection]) => toSection !== fromSection).map(([to]) => [from, to]),
    );
    for (const [from = "/", to = "/"] of pairs) {
      const via = `${from}${to}`.includes("/posts/") ? ["/blog"] : [];
      expect(shape(from, to)).toEqual(expected("pan", from, to, ...via));
    }
    expect(Math.hypot(...offsetOf("/blog", "/projects"))).toBeCloseTo(3.4, 10);
    expect(route("/projects", "/blog")?.offset).toEqual(offsetOf("/projects", "/blog"));
    expect(route("/posts/hello", "/music")?.offset[2]).toBe(-14);
  });

  it("flies sideways along the row of supplementary pages, through the homepage", () => {
    expect(shape("/", "/about")).toEqual(expected("right", "/", "/about"));
    expect(shape("/about", "/")).toEqual(expected("left", "/about", "/"));
    expect(shape("/about", "/contact")).toEqual(expected("right", "/about", "/contact"));
    expect(shape("/", "/cv")).toEqual(expected("left", "/", "/cv"));
    expect(shape("/about", "/cv")).toEqual(expected("left", "/about", "/cv", "/"));
    expect(shape("/cv", "/about")).toEqual(expected("right", "/cv", "/about", "/"));
    expect(shape("/blog", "/cv")).toEqual(expected("left", "/blog", "/cv", "/"));
    expect(shape("/blog", "/about")).toEqual(expected("right", "/blog", "/about", "/"));
    expect(shape("/blog", "/developers")).toEqual(
      expected("right", "/blog", "/developers", "/", ...ROW.slice(0, 3)),
    );
    expect(shape("/posts/hello", "/developers")).toEqual(
      expected("right", "/posts/hello", "/developers", "/blog", "/", ...ROW.slice(0, 3)),
    );
    expect(shape("/developers", "/")).toEqual(
      expected("left", "/developers", "/", ...ROW.slice(0, 3).reverse()),
    );
    expect(shape("/about", "/music")).toEqual(expected("left", "/about", "/music", "/"));
    for (const to of ROW) {
      for (const from of ["/", "/blog", "/posts/hello", "/vignettes/first"]) {
        expect(route(from, to)?.direction).toBe("right");
        expect(route(to, from)?.direction).toBe("left");
        expect(route(from, `${to}/`)).toEqual(route(from, to));
      }
      expect(route(to, `${to}/`)).toBeUndefined();
    }
    expect(route("/blog", "/developers")?.offset[2]).toBe(-14);
  });

  it("seeds each flight's jostle from its two pages alone", () => {
    expect(route("/blog", "/about")?.seed).toBe(route("/blog/", "/about")?.seed);
    expect(route("/blog", "/about")?.seed).not.toBe(route("/about", "/blog")?.seed);
    expect(route("/", "/blog")?.seed).not.toBe(route("/", "/music")?.seed);
  });

  it("brings a journey back to where it started", () => {
    for (const journey of [
      ["/", "/blog", "/developers", "/"],
      ["/about", "/blog", "/about"],
      ["/", "/posts/hello", "/"],
      ["/posts/hello", "/music", "/posts/hello"],
      ["/blog", "/projects", "/photography", "/blog"],
    ]) {
      for (const axis of travelled(journey)) expect(axis).toBeCloseTo(0, 10);
    }
  });

  it("adds every flight of any journey up to the offset between its two ends", () => {
    const pages = ["/", ...SUPPLEMENTARY_PATHS, ...SECTION_PLACES.map(([path]) => path)];
    let seed = 7;
    const next = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let run = 0; run < 60; run++) {
      const journey = Array.from(
        { length: 2 + Math.floor(next() * 8) },
        () => pages[Math.floor(next() * pages.length)] ?? "/",
      );
      const total = travelled(journey);
      const expected = offsetOf(journey[0] ?? "/", journey.at(-1) ?? "/");
      for (const axis of [0, 1, 2] as const) expect(total[axis]).toBeCloseTo(expected[axis], 9);
    }
  });

  it("passes in front of real pages' spheres, in the world they share", () => {
    const pages = ["/", ...SUPPLEMENTARY_PATHS, ...SECTION_PLACES.map(([path]) => path)];
    const world = pages.map(placed);
    for (const from of pages) {
      for (const to of pages) {
        const flight = route(from, to);
        if (!flight || !("passes" in flight)) continue;
        const start = placed(from);
        for (const [i, centre] of flight.passing.entries()) {
          const sphere: Vec3 = [start[0] + centre[0], start[1] + centre[1], start[2] + centre[2]];
          const nearest = Math.min(
            ...world.map((place) =>
              Math.hypot(place[0] - sphere[0], place[1] - sphere[1], place[2] - sphere[2]),
            ),
          );
          expect(nearest).toBeLessThan(1e-9);
          const camera = frameAt(flight, flight.passes[i] ?? 0).leaving.camera;
          const eye: Vec3 = [start[0] + camera[0], start[1] + camera[1], start[2] + camera[2]];
          expect(Math.hypot(eye[0] - sphere[0], eye[1] - sphere[1])).toBeLessThan(0.05);
          expect(eye[2]).toBeLessThan(sphere[2]);
        }
      }
    }
  });

  it("keeps the root fade to and from a page with no place", () => {
    for (const path of ["/postscript", "/about/nothing", "/posts"]) {
      for (const other of ["/", "/blog", "/posts/hello", "/about"]) {
        expect(route(path, other)).toBeUndefined();
        expect(route(other, path)).toBeUndefined();
      }
    }
    expect(route("/", "/")).toBeUndefined();
  });

  it("declines on a viewport with no size", () => {
    for (const size of [
      { width: 0, height: 800 },
      { width: 1280, height: 0 },
    ]) {
      expect(
        flightRoute({ from: url("/"), to: url("/about"), reducedMotion: false, viewport: size }),
      ).toBeUndefined();
    }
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

  const windowRoute = (from: string, to: string) => {
    const size = { width: view().innerWidth, height: view().innerHeight };
    const planned = flightRoute({
      from: url(from),
      to: url(to),
      reducedMotion: false,
      viewport: size,
    });
    if (!planned) throw new Error(`${from} to ${to} does not fly`);
    return planned;
  };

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
    const canvasRoute = flightRoute({
      from: url("/"),
      to: url("/about"),
      reducedMotion: false,
      viewport: { width: 390, height: 664 },
    });
    if (!canvasRoute) throw new Error("the homepage to About does not fly");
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
    expect(flightFrame()).toEqual(frameAt(windowRoute("/", "/blog"), 0.5));

    advance(600);

    for (const card of cards) expect(card.finish).toHaveBeenCalledTimes(1);
    expect(frames).toHaveLength(0);
    expect(flightFrame()).toEqual(frameAt(windowRoute("/", "/blog"), 1));
  });

  it("launches the cards on the first frame after ready, not the stale clock ready sees", async () => {
    const transition = new FakeViewTransition();
    swap(prepare("/", "/blog"), transition);
    clock = 5000;
    transition.resolveReady();
    await settle();

    advance(400);

    expect(cards.map((card) => card.currentTime)).toEqual([0, 0]);
    expect(flightFrame()).toEqual(frameAt(windowRoute("/", "/blog"), 0));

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

    const planned = windowRoute("/blog", "/about");
    if (!("pulled" in planned)) throw new Error("Blog to About is not a sideways flight");
    const cruising = Math.round((planned.ms * (planned.pulled + planned.pushing)) / 2);
    expect(animate.mock.calls.map(([, options]) => options.duration)).toEqual([
      planned.ms,
      planned.ms,
    ]);
    expect(cards).toHaveLength(2);
    expect(animateBackdrop).not.toHaveBeenCalled();
    expect(backdrop.style.getPropertyValue("--depth-fog")).toBe("");
    expect(flightFrame()?.fog).toBe(0.3);
    advance(0);
    advance(cruising);
    expect(flightFrame()).toEqual(frameAt(planned, cruising / planned.ms));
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

  it("pans between sections on the route's clock with the destination's entrance kept", async () => {
    const transition = new FakeViewTransition();
    const newDocument = swap(prepare("/blog", "/photography"), transition);

    expect(html().dataset.flight).toBe("pan");
    expect(newDocument.documentElement.dataset.flight).toBe("pan");
    expect(newDocument.documentElement.dataset.motion).toBeUndefined();

    transition.resolveReady();
    await settle();

    const panned = windowRoute("/blog", "/photography");
    expect(animate.mock.calls.map(([, options]) => options.duration)).toEqual([
      panned.ms,
      panned.ms,
    ]);
    advance(0);
    advance(panned.ms / 2);
    expect(flightFrame()).toEqual(frameAt(panned, 0.5));
    expect(flightFrame()?.leaving.opacity).toBe(1);
    expect(flightFrame()?.arriving.opacity).toBe(1);
  });

  it("flies between supplementary pages by where they sit, skipping only a revisit's entrance", () => {
    recordVisit("/contact");
    for (const [from, to, direction, motion] of [
      ["/about", "/cv", "left", undefined],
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
