// @vitest-environment happy-dom
import { startEntranceSfx } from "@lib/client/entrance-sfx";
import { playSfx } from "@lib/sfx";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("@lib/sfx", () => ({ playSfx: vi.fn() }));

const html = () => document.documentElement;
let stop: () => void = () => {};

function element(duration = 150) {
  const target = document.createElement("div");
  target.className = "animate-fade-up";
  Object.defineProperty(target, "getAnimations", {
    value: () => [
      { animationName: "fadeUpFade", effect: { getTiming: () => ({ duration }) } },
      { animationName: "fadeUpMove", effect: { getTiming: () => ({ duration }) } },
    ],
  });
  document.body.append(target);
  return target;
}

function start(target: Element, animationName = "fadeUpFade") {
  target.dispatchEvent(new AnimationEvent("animationstart", { bubbles: true, animationName }));
}

function landed() {
  return new Promise((resolve) => setTimeout(resolve));
}

beforeEach(() => {
  vi.mocked(playSfx).mockClear();
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) => ({ matches: false, media: query }) as unknown as MediaQueryList,
  );
  stop = startEntranceSfx();
});

afterEach(() => {
  stop();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
  delete html().dataset.motion;
  delete html().dataset.flight;
});

describe("startEntranceSfx", () => {
  it("plays the fade-up sound once per element, on the fade keyframe", () => {
    const target = element();

    start(target, "fadeUpFade");
    start(target, "fadeUpMove");

    expect(playSfx).toHaveBeenCalledTimes(1);
    expect(playSfx).toHaveBeenCalledWith("fadeUp");
  });

  it("plays the flicker sound on the flicker keyframe", () => {
    const target = document.createElement("span");
    document.body.append(target);

    start(target, "flickerIn");

    expect(vi.mocked(playSfx).mock.calls).toEqual([["flicker"]]);
  });

  it("plays each held sound once when a flight lands", async () => {
    html().dataset.flight = "right";
    start(element());
    start(element(), "flickerIn");
    start(element(), "flickerIn");
    delete html().dataset.flight;
    await landed();

    expect(vi.mocked(playSfx).mock.calls).toEqual([["fadeUp"], ["flicker"]]);
  });

  it("stays silent on a revisit, a skip or under reduced motion", () => {
    for (const motion of ["revisit", "skipped"]) {
      html().dataset.motion = motion;
      start(element());
    }
    delete html().dataset.motion;
    vi.mocked(window.matchMedia).mockImplementation(
      (query) => ({ matches: true, media: query }) as unknown as MediaQueryList,
    );
    start(element());

    expect(playSfx).not.toHaveBeenCalled();
  });

  it("stays silent for a zero-duration hold", () => {
    start(element(0));

    expect(playSfx).not.toHaveBeenCalled();
  });

  it("waits for a flight to land and plays once for the entrances it held", async () => {
    html().dataset.flight = "right";
    start(element());
    start(element());

    expect(playSfx).not.toHaveBeenCalled();

    delete html().dataset.flight;
    await landed();

    expect(playSfx).toHaveBeenCalledTimes(1);
  });

  it("drops a held sound when the page is left before landing", async () => {
    html().dataset.flight = "right";
    start(element());
    stop();
    delete html().dataset.flight;
    await landed();

    expect(playSfx).not.toHaveBeenCalled();
  });

  it("stops listening once cleaned up", () => {
    stop();
    start(element());

    expect(playSfx).not.toHaveBeenCalled();
  });
});
