// @vitest-environment happy-dom
import { rolodexTurn, startRolodex } from "@lib/rolodex";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

const SITE = "https://m4t.tf";
const url = (path: string) => new URL(path, SITE);

function titleLink(href: string) {
  document.body.innerHTML = `<span data-title><a href="${href}"><span id="glyph">B</span></a></span><a id="plain" href="${href}">x</a>`;
  return document.getElementById("glyph") as Element;
}

describe("rolodexTurn", () => {
  const turn = (from: string, to: string, sourceElement?: Element | null, reducedMotion = false) =>
    rolodexTurn({ from: url(from), to: url(to), sourceElement, reducedMotion });

  it("spins forward when a homepage title opens its section", () => {
    expect(turn("/", "/photography", titleLink("/photography"))).toBe("forward");
  });

  it("keeps the crossfade for a homepage link that is not a title", () => {
    titleLink("/blog");
    expect(turn("/", "/blog", document.getElementById("plain"))).toBeUndefined();
    expect(turn("/", "/blog")).toBeUndefined();
  });

  it("spins back from any page to the homepage, with or without a source", () => {
    expect(turn("/music", "/")).toBe("back");
    expect(turn("/blog/", "/", document.createElement("a"))).toBe("back");
    expect(turn("/about", "/")).toBe("back");
  });

  it("leaves navigations that neither leave nor reach the homepage alone", () => {
    expect(turn("/blog", "/music")).toBeUndefined();
    expect(turn("/", "/")).toBeUndefined();
  });

  it("declines under reduced motion and across origins", () => {
    expect(turn("/", "/blog", titleLink("/blog"), true)).toBeUndefined();
    expect(turn("/music", "/", null, true)).toBeUndefined();
    expect(
      rolodexTurn({
        from: url("/music"),
        to: new URL("https://example.com/"),
        reducedMotion: false,
      }),
    ).toBeUndefined();
  });
});

describe("startRolodex", () => {
  const html = () => document.documentElement;

  function prepare(from: string, to: string, sourceElement?: Element) {
    document.dispatchEvent(
      Object.assign(new Event("astro:before-preparation"), {
        from: url(from),
        to: url(to),
        sourceElement,
      }),
    );
    document.dispatchEvent(new Event("astro:after-preparation"));
  }

  function swap() {
    let finish = () => {};
    const finished = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const newDocument = document.implementation.createHTMLDocument();
    document.dispatchEvent(
      Object.assign(new Event("astro:before-swap"), {
        newDocument,
        viewTransition: { finished },
      }),
    );
    document.dispatchEvent(new Event("astro:after-swap"));
    return { newDocument, finish };
  }

  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    startRolodex();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete html().dataset.rolodex;
  });

  it("marks the turn on both documents and clears it once the transition finishes", async () => {
    prepare("/", "/blog", titleLink("/blog"));

    expect(html().dataset.rolodex).toBe("forward");

    const { newDocument, finish } = swap();

    expect(newDocument.documentElement.dataset.rolodex).toBe("forward");
    expect(html().style.getPropertyValue("--rolodex-new-top")).toBe("0px");

    finish();
    await Promise.resolve();
    await Promise.resolve();

    expect(html().dataset.rolodex).toBeUndefined();
    expect(html().style.getPropertyValue("--rolodex-new-top")).toBe("");
  });

  it("sets nothing for a navigation outside its scope", () => {
    prepare("/", "/about");

    expect(html().dataset.rolodex).toBeUndefined();
    expect(swap().newDocument.documentElement.dataset.rolodex).toBeUndefined();
  });

  it("does not let a finished turn clear the navigation that replaced it", async () => {
    prepare("/music", "/");
    const first = swap();
    prepare("/", "/music", titleLink("/music"));

    first.finish();
    await Promise.resolve();
    await Promise.resolve();

    expect(html().dataset.rolodex).toBe("forward");
  });
});
