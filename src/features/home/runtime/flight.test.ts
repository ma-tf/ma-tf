// @vitest-environment happy-dom
import { flightFrame, flightRoute, startFlight } from "@features/home/runtime/flight";
import { sectionCentre } from "@features/home/runtime/flight-path";
import { sectionPaths } from "@lib/site-nav";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const sfx = vi.hoisted(() => ({ playSfx: vi.fn(), wakeSfx: vi.fn() }));

vi.mock("@lib/sfx", () => sfx);

const SITE = "https://m4t.tf";
const url = (path: string) => new URL(path, SITE);
const ahead = sectionCentre();
const centreOf = (index: number) => sectionCentre(index / sectionPaths.length);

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

function titleLink(href: string) {
  document.body.innerHTML = `<main></main><span data-title><a href="${href}"><span id="glyph">B</span></a></span><a id="plain" href="${href}">x</a>`;
  return document.getElementById("glyph") as Element;
}

const route = (from: string, to: string, sourceElement?: Element | null, reducedMotion = false) =>
  flightRoute({ from: url(from), to: url(to), sourceElement, reducedMotion });

describe("flightRoute", () => {
  it("flies forward to every section from its homepage title, at its own sphere", () => {
    for (const [index, path] of sectionPaths.entries()) {
      expect(route("/", path, titleLink(path))).toEqual({
        direction: "forward",
        section: centreOf(index),
      });
    }
  });

  it("keeps the crossfade for a homepage link that is not a title", () => {
    titleLink("/blog");
    expect(route("/", "/blog", document.getElementById("plain"))).toBeUndefined();
    expect(route("/", "/blog")).toBeUndefined();
    expect(route("/about", "/blog", titleLink("/blog"))).toBeUndefined();
  });

  it("flies back home from every section and its subpages, from that section's sphere", () => {
    for (const [index, path] of sectionPaths.entries()) {
      const back = { direction: "back", section: centreOf(index) };
      expect(route(path, "/")).toEqual(back);
      expect(route(`${path}/anything`, "/", document.createElement("a"))).toEqual(back);
    }
  });

  it("flies a blog post back home from the blog sphere", () => {
    const blog = centreOf(sectionPaths.indexOf("/blog"));
    expect(route("/posts/hello-world", "/")).toEqual({ direction: "back", section: blog });
    expect(route("/vignettes/first/", "/")?.section).toEqual(
      centreOf(sectionPaths.indexOf("/vignettes")),
    );
  });

  it("flies any other page back home from straight ahead", () => {
    for (const path of ["/about", "/contact", "/privacy", "/developers", "/cv", "/postscript"]) {
      expect(route(path, "/")).toEqual({ direction: "back", section: ahead });
    }
  });

  it("leaves navigations that neither leave nor reach the homepage alone", () => {
    expect(route("/blog", "/music")).toBeUndefined();
    expect(route("/", "/")).toBeUndefined();
    expect(route("/", "/about", titleLink("/about"))).toBeUndefined();
  });

  it("declines under reduced motion and across origins", () => {
    expect(route("/", "/blog", titleLink("/blog"), true)).toBeUndefined();
    expect(route("/music", "/", null, true)).toBeUndefined();
    expect(
      flightRoute({
        from: url("/music"),
        to: new URL("https://example.com/"),
        reducedMotion: false,
      }),
    ).toBeUndefined();
  });
});

describe("startFlight", () => {
  const html = () => document.documentElement;
  const view = () => document.defaultView as Window & typeof globalThis;
  let animate: ReturnType<typeof vi.fn>;
  let cards: Array<{ cancel: ReturnType<typeof vi.fn>; currentTime: number }>;
  let reduced = false;

  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  function prepare(from: string, to: string, sourceElement?: Element) {
    const navigation = new AbortController();
    document.dispatchEvent(
      Object.assign(new Event("astro:before-preparation"), {
        from: url(from),
        to: url(to),
        sourceElement,
        signal: navigation.signal,
      }),
    );
    document.dispatchEvent(new Event("astro:after-preparation"));
    return navigation.signal;
  }

  function swap(signal: AbortSignal, viewTransition: unknown) {
    const newDocument = document.implementation.createHTMLDocument();
    document.dispatchEvent(
      Object.assign(new Event("astro:before-swap"), { newDocument, signal, viewTransition }),
    );
    document.dispatchEvent(new Event("astro:after-swap"));
    return newDocument;
  }

  function expectLanded() {
    expect(html().dataset.flight).toBeUndefined();
    expect(html().style.getPropertyValue("--flight-old-top")).toBe("");
    expect(html().style.getPropertyValue("--flight-new-top")).toBe("");
    expect(flightFrame()).toBeUndefined();
  }

  beforeAll(() => {
    startFlight();
  });

  beforeEach(() => {
    reduced = false;
    sfx.playSfx.mockClear();
    sfx.wakeSfx.mockClear();
    cards = [];
    animate = vi.fn(() => {
      const card = { cancel: vi.fn(), currentTime: 0 };
      cards.push(card);
      return card;
    });
    html().animate = animate as unknown as HTMLElement["animate"];
    Object.assign(view(), {
      ViewTransition: FakeViewTransition,
      matchMedia: () => ({ matches: reduced }),
    });
    Object.assign(document, { startViewTransition: () => new FakeViewTransition() });
  });

  afterEach(() => {
    prepare("/about", "/contact");
  });

  it("flies forward, plays both cards on ready and clears everything once finished", async () => {
    const signal = prepare("/", "/photography", titleLink("/photography"));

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

  it("wakes the sound when a flight is planned and plays it once the cards fly", async () => {
    for (const [from, to, source] of [
      ["/", "/music", titleLink("/music")],
      ["/music", "/", undefined],
    ] as const) {
      sfx.playSfx.mockClear();
      sfx.wakeSfx.mockClear();
      const transition = new FakeViewTransition();
      const signal = prepare(from, to, source);

      expect(sfx.wakeSfx).toHaveBeenCalledTimes(1);

      swap(signal, transition);

      expect(sfx.playSfx).not.toHaveBeenCalled();

      transition.resolveReady();
      await settle();

      expect(sfx.playSfx.mock.calls).toEqual([["flight"]]);
    }
  });

  it("marks a flight back home on both documents", () => {
    const signal = prepare("/posts/hello", "/");
    expect(html().dataset.flight).toBe("back");
    expect(swap(signal, new FakeViewTransition()).documentElement.dataset.flight).toBe("back");
  });

  it("sets nothing for a navigation outside its scope", () => {
    const signal = prepare("/", "/about");
    const newDocument = swap(signal, new FakeViewTransition());

    expect(newDocument.documentElement.dataset.flight).toBeUndefined();
    expect(sfx.wakeSfx).not.toHaveBeenCalled();
    expectLanded();
  });

  it("does not fly without native view transitions", async () => {
    Object.assign(document, { startViewTransition: undefined });
    const signal = prepare("/", "/music", titleLink("/music"));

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
    prepare("/", "/music", titleLink("/music"));
    expect(html().dataset.flight).toBeUndefined();
    expect(sfx.wakeSfx).not.toHaveBeenCalled();
  });

  it("lands at once when the router simulates the transition, as on a swipe back", async () => {
    const signal = prepare("/music", "/");
    let finish = () => {};
    let ready = () => {};
    const simulated = {
      ready: new Promise<void>((resolve) => {
        ready = resolve;
      }),
      finished: new Promise<void>((resolve) => {
        finish = resolve;
      }),
      skipTransition: () => {},
    };
    const newDocument = swap(signal, simulated);
    finish();
    await settle();
    ready();
    await settle();

    expect(newDocument.documentElement.dataset.flight).toBeUndefined();
    expect(animate).not.toHaveBeenCalled();
    expectLanded();
  });

  it("skips a running flight before an interrupting navigation clears it", async () => {
    const first = new FakeViewTransition();
    swap(prepare("/", "/blog", titleLink("/blog")), first);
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
    const staleSignal = prepare("/", "/blog", titleLink("/blog"));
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
