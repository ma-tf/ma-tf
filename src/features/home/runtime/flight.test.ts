// @vitest-environment happy-dom
import type { Vec3 } from "@features/home/runtime/sphere-geometry";

import { flightFrame, flightRoute, sphereBounds, startFlight } from "@features/home/runtime/flight";
import {
  cardKeyframes,
  focalPixels,
  frameAt,
  placeCentre,
} from "@features/home/runtime/flight-path";
import { placeOf } from "@lib/page-inventory";
import { recordVisit, startRootState } from "@lib/root-state";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const sfx = vi.hoisted(() => ({ playSfx: vi.fn(), wakeSfx: vi.fn() }));

vi.mock("@lib/sfx", () => sfx);

const SITE = "https://m4t.tf";
const url = (path: string) => new URL(path, SITE);
const SUPPLEMENTARY_PATHS = ["/about", "/cv", "/contact", "/privacy", "/developers"];
const viewport = { width: 1920, height: 1080 };
const placed = (path: string): Vec3 => {
  const place = placeOf(path);
  if (!place) throw new Error(`${path} has no place`);
  return placeCentre(place, viewport);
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
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const fire = (type: string, detail: object = {}) =>
    document.dispatchEvent(Object.assign(new Event(type), detail));
  let cards: ReturnType<typeof gated>[] = [];
  const animate = vi.fn((_keyframes: Keyframe[], _options: KeyframeAnimationOptions) => {
    const card = gated();
    cards.push(card);
    return card;
  });
  let clock = 0;
  let frames: FrameRequestCallback[] = [];

  function gated() {
    const gate = { resolve: () => {}, reject: (_reason: unknown) => {} };
    const promise = new Promise<void>((resolve, reject) =>
      Object.assign(gate, { resolve, reject }),
    );
    promise.catch(() => {});
    const cancel = vi.fn(() => gate.reject(new Error("cancelled")));
    return { ...gate, ready: promise, currentTime: 0, pause: vi.fn(), finish: vi.fn(), cancel };
  }

  class FakeViewTransition {
    readyGate = gated();
    finishedGate = gated();
    ready = this.readyGate.ready;
    finished = this.finishedGate.ready;
    skipTransition = vi.fn(() => {
      this.readyGate.reject(new Error("skipped"));
      this.finishedGate.resolve();
    });
  }

  function advance(ms: number) {
    clock += ms;
    const due = frames;
    frames = [];
    for (const frame of due) frame(clock);
  }

  function prepare(from: string, to: string, controller = new AbortController()) {
    const navigation = { signal: controller.signal, to: url(to) };
    fire("astro:before-preparation", { from: url(from), ...navigation });
    fire("astro:after-preparation");
    return navigation;
  }

  function swap(navigation: object, viewTransition: unknown, after = true) {
    const newDocument = document.implementation.createHTMLDocument();
    fire("astro:before-swap", { newDocument, viewTransition, ...navigation });
    if (!after) return newDocument;
    const { motion } = newDocument.documentElement.dataset;
    if (motion) html().dataset.motion = motion;
    fire("astro:after-swap");
    return newDocument;
  }

  const windowRoute = (from: string, to: string) => {
    const planned = flightRoute({
      from: url(from),
      to: url(to),
      reducedMotion: false,
      viewport: { width: view().innerWidth, height: view().innerHeight },
    });
    if (!planned) throw new Error(`${from} to ${to} does not fly`);
    return planned;
  };

  function expectLanded() {
    expect(html().dataset.flight).toBeUndefined();
    for (const property of ["old-top", "new-top", "centre", "bottom"]) {
      expect(html().style.getPropertyValue(`--flight-${property}`)).toBe("");
    }
    expect(flightFrame(clock)).toBeUndefined();
  }

  beforeAll(() => {
    startFlight();
    startRootState();
  });

  beforeEach(() => {
    sessionStorage.clear();
    delete html().dataset.motion;
    sfx.playSfx.mockClear();
    sfx.wakeSfx.mockClear();
    cards = [];
    animate.mockClear();
    html().animate = animate as unknown as HTMLElement["animate"];
    clock = 0;
    frames = [];
    Object.assign(view(), {
      ViewTransition: FakeViewTransition,
      matchMedia: () => ({ matches: false }),
      requestAnimationFrame: (frame: FrameRequestCallback) => frames.push(frame),
    });
    Object.assign(document, { startViewTransition: () => new FakeViewTransition() });
  });

  afterEach(() => {
    prepare("/", "/");
  });

  it("flies forward, sounds once the first card is ready and clears everything once finished", async () => {
    const navigation = prepare("/", "/photography");

    expect(html().dataset.flight).toBe("forward");
    expect(sfx.wakeSfx).toHaveBeenCalledTimes(1);
    expect(flightFrame(clock)).toBeUndefined();

    const transition = new FakeViewTransition();
    const newDocument = swap(navigation, transition);

    expect(newDocument.documentElement.dataset.flight).toBe("forward");
    expect(html().style.getPropertyValue("--flight-new-top")).toBe("0px");

    transition.readyGate.resolve();
    await settle();

    expect(animate.mock.calls.map(([, options]) => options)).toEqual(
      (["old", "new"] as const).map((side) => ({
        duration: windowRoute("/", "/photography").ms,
        fill: "both",
        pseudoElement: `::view-transition-${side}(flight-card)`,
      })),
    );
    expect(sfx.playSfx).not.toHaveBeenCalled();
    cards[0]?.resolve();
    await settle();
    expect(sfx.playSfx.mock.calls).toEqual([["flight"]]);

    transition.finishedGate.resolve();
    await settle();

    expectLanded();
    for (const card of cards) expect(card.cancel).toHaveBeenCalled();
  });

  it("steps both cards from the first frame after ready, on the clock the sphere reads", async () => {
    const transition = new FakeViewTransition();
    swap(prepare("/", "/blog"), transition);
    clock = 5000;
    transition.readyGate.resolve();
    await settle();

    for (const card of cards) expect(card.pause).toHaveBeenCalled();
    advance(400);

    expect(cards.map((card) => card.currentTime)).toEqual([0, 0]);
    expect(flightFrame(clock)).toEqual(frameAt(windowRoute("/", "/blog"), 0));

    advance(450);

    expect(cards.map((card) => card.currentTime)).toEqual([450, 450]);
    expect(flightFrame(clock)).toEqual(frameAt(windowRoute("/", "/blog"), 0.5));

    advance(600);

    for (const card of cards) expect(card.finish).toHaveBeenCalledTimes(1);
    expect(frames).toHaveLength(0);
    expect(flightFrame(clock)).toEqual(frameAt(windowRoute("/", "/blog"), 1));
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

    transition.readyGate.resolve();
    await settle();

    const [keyframes] = animate.mock.calls[1] ?? [];
    const canvasRoute = flightRoute({
      from: url("/"),
      to: url("/about"),
      reducedMotion: false,
      viewport: { width: 390, height: 664 },
    });
    if (!canvasRoute) throw new Error("the homepage to About does not fly");
    expect(keyframes).toEqual(cardKeyframes(canvasRoute, "arriving", focalPixels(390, 664)));
  });

  it("falls back to the window when the sphere's canvas has no box", () => {
    document.body.innerHTML = "<main></main>";
    Object.assign(view(), { innerWidth: 390, innerHeight: 844 });

    expect(sphereBounds(document)).toEqual({ width: 390, height: 844, centre: 422, bottom: 844 });
  });

  it("marks every kind of flight on both documents", () => {
    for (const [from, to, direction] of [
      ["/blog", "/posts/hello", "forward"],
      ["/posts/hello", "/", "back"],
      ["/blog", "/photography", "pan"],
      ["/about", "/cv", "left"],
      ["/blog", "/about", "right"],
    ] as const) {
      const newDocument = swap(prepare(from, to), new FakeViewTransition());

      expect(html().dataset.flight).toBe(direction);
      expect(newDocument.documentElement.dataset.flight).toBe(direction);
    }
  });

  it.each([
    ["outside its scope", "/postscript", {}],
    ["on a transition the router simulates", "/music", { transition: {} }],
    ["under reduced motion", "/music", { reduced: true }],
    ["without native view transitions", "/music", { native: false }],
  ])("lands at once without flying %s", async (_moment, from, gates) => {
    const {
      transition = new FakeViewTransition(),
      reduced = false,
      native = true,
    } = gates as {
      transition?: unknown;
      reduced?: boolean;
      native?: boolean;
    };
    Object.assign(view(), { matchMedia: () => ({ matches: reduced }) });
    if (!native) Object.assign(document, { startViewTransition: undefined });
    const newDocument = swap(prepare(from, "/"), transition);
    await settle();

    expect(newDocument.documentElement.dataset.flight).toBeUndefined();
    expect(animate).not.toHaveBeenCalled();
    expectLanded();
  });

  it.each([
    ["before the swap", false],
    ["after the swap", true],
  ])("lands at once with the entrance as it stood when the flight fails %s", async (_, after) => {
    const transition = new FakeViewTransition();
    const newDocument = swap(prepare("/blog", "/about"), transition, after);
    html().dataset.motion = "skipped";
    transition.readyGate.reject(new Error("resized"));
    await settle();

    expect(newDocument.documentElement.dataset.flight).toBeUndefined();
    expect(html().dataset.motion).toBe("skipped");
    expectLanded();
  });

  it("does not fly without native view transitions", async () => {
    Object.assign(document, { startViewTransition: undefined });
    const navigation = prepare("/", "/music");

    expect(html().dataset.flight).toBeUndefined();
    expect(sfx.wakeSfx).not.toHaveBeenCalled();

    const transition = new FakeViewTransition();
    const newDocument = swap(navigation, transition);
    transition.readyGate.resolve();
    await settle();

    expect(newDocument.documentElement.dataset.flight).toBeUndefined();
    expect(animate).not.toHaveBeenCalled();
    expectLanded();
  });

  it("removes the flight from both documents when ready rejects", async () => {
    const transition = new FakeViewTransition();
    const newDocument = swap(prepare("/", "/blog"), transition, false);

    expect(html().dataset.flight).toBe("forward");
    expect(newDocument.documentElement.dataset.flight).toBe("forward");

    transition.readyGate.reject(new Error("hidden"));
    await settle();

    expect(html().dataset.flight).toBeUndefined();
    expect(newDocument.documentElement.dataset.flight).toBeUndefined();
    expect(animate).not.toHaveBeenCalled();
    expectLanded();
  });

  it("abandons a flight whose navigation is aborted after its preparation", async () => {
    const controller = new AbortController();
    const navigation = prepare("/", "/blog", controller);

    expect(html().dataset.flight).toBe("forward");

    controller.abort();

    expectLanded();
    const newDocument = swap(navigation, new FakeViewTransition());
    await settle();

    expect(newDocument.documentElement.dataset.flight).toBeUndefined();
    expect(animate).not.toHaveBeenCalled();
    expectLanded();
  });

  it("skips and clears a running flight whose navigation is aborted", async () => {
    const controller = new AbortController();
    const transition = new FakeViewTransition();
    swap(prepare("/", "/blog", controller), transition);
    transition.readyGate.resolve();
    await settle();

    controller.abort();
    await settle();

    expect(transition.skipTransition).toHaveBeenCalled();
    for (const card of cards) expect(card.cancel).toHaveBeenCalled();
    expectLanded();
  });

  it("ignores the abort of a navigation a newer flight has replaced", () => {
    const stale = new AbortController();
    prepare("/blog", "/about", stale);
    prepare("/about", "/cv");
    stale.abort();

    expect(html().dataset.flight).toBe("left");
  });

  it.each([
    ["while its cards are pending", false],
    ["just as its first card is ready", true],
  ])("skips and silences a flight interrupted %s", async (_moment, ready) => {
    const first = new FakeViewTransition();
    swap(prepare("/", "/blog"), first);
    first.readyGate.resolve();
    await settle();

    if (ready) cards[0]?.resolve();
    const navigation = prepare("/blog", "/");
    await settle();

    expect(first.skipTransition).toHaveBeenCalled();
    for (const card of cards) expect(card.cancel).toHaveBeenCalled();
    expect(sfx.playSfx).not.toHaveBeenCalled();

    swap(navigation, new FakeViewTransition());

    expect(html().dataset.flight).toBe("back");
    expect(html().style.getPropertyValue("--flight-new-top")).toBe("0px");
  });

  it("never lets a stale swap or failure touch the navigation that replaced it", async () => {
    recordVisit("/contact");
    const stale = new FakeViewTransition();
    stale.skipTransition = vi.fn();
    const staleNavigation = prepare("/blog", "/about");
    swap(staleNavigation, stale);

    const navigation = prepare("/about", "/contact");
    const staleDocument = swap(staleNavigation, new FakeViewTransition());
    stale.readyGate.reject(new Error("skipped"));
    stale.finishedGate.resolve();
    await settle();

    expect(animate).not.toHaveBeenCalled();
    expect(staleDocument.documentElement.dataset.flight).toBeUndefined();
    expect(html().dataset.flight).toBe("right");
    expect(flightFrame(clock)).toBeUndefined();

    const current = new FakeViewTransition();
    swap(navigation, current);
    current.readyGate.resolve();
    await settle();

    expect(html().dataset.motion).toBe("revisit");
    expect(html().dataset.flight).toBe("right");
    expect(animate).toHaveBeenCalledTimes(2);
    expect(flightFrame(clock)?.leaving.opacity).toBe(1);
  });
});
