// @vitest-environment happy-dom
import { flightFrame, flightRoute, sphereBounds, startFlight } from "@features/home/runtime/flight";
import { cardKeyframes, focalPixels, frameAt } from "@features/home/runtime/flight-path";
import { planFlight } from "@features/home/runtime/flight-plan";
import { recordVisit, startRootState } from "@lib/root-state";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const sfx = vi.hoisted(() => ({ playSfx: vi.fn(), wakeSfx: vi.fn() }));

vi.mock("@lib/sfx", () => sfx);

const SITE = "https://m4t.tf";
const url = (path: string) => new URL(path, SITE);
const viewport = { width: 1920, height: 1080 };

const route = (from: string, to: string, reducedMotion = false) =>
  flightRoute({ from: url(from), to: url(to), reducedMotion, viewport });

describe("flightRoute", () => {
  it("plans the flight between the two pages' visit paths", () => {
    for (const [from, to, fromPath, toPath] of [
      ["/", "/posts/hello", "/", "/posts/hello"],
      ["/blog/", "/about", "/blog", "/about"],
      ["/about", "/cv/", "/about", "/cv"],
      ["/posts/hello/", "/music", "/posts/hello", "/music"],
      ["/developers/", "/", "/developers", "/"],
    ] as const) {
      expect(route(from, to)).toEqual(planFlight(fromPath, toPath, viewport));
    }
    expect(route("/about", "/about/")).toBeUndefined();
  });

  it("seeds each flight's jostle from its two pages alone", () => {
    expect(route("/blog", "/about")?.seed).toBe(route("/blog/", "/about")?.seed);
  });

  it("keeps the root fade to and from a page with no place", () => {
    for (const path of ["/postscript", "/about/nothing", "/posts"]) {
      for (const other of ["/", "/blog", "/posts/hello", "/about"]) {
        expect(route(path, other)).toBeUndefined();
        expect(route(other, path)).toBeUndefined();
      }
    }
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
    expect(sfx.playSfx.mock.calls).toEqual([
      ["flight", { maxMs: windowRoute("/", "/photography").ms, fadeMs: 600 }],
    ]);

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
