// @vitest-environment happy-dom
import { startEntranceSfx } from "@lib/client/entrance-sfx";
import { playSfx } from "@lib/sfx";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("@lib/sfx", () => ({ playSfx: vi.fn() }));

const gate = vi.hoisted(() => ({
  holding: false,
  held: [] as (() => void)[],
  policies: [] as unknown[],
}));

vi.mock("@lib/client/entrance", () => ({
  gateEntrance: (start: () => void, policy: unknown) => {
    gate.policies.push(policy);
    if (!gate.holding) {
      start();
      return () => {};
    }
    let live = true;
    gate.held.push(() => {
      if (live) start();
    });
    return () => {
      live = false;
    };
  },
}));

function land() {
  gate.holding = false;
  for (const start of gate.held.splice(0)) start();
}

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

beforeEach(() => {
  vi.mocked(playSfx).mockClear();
  gate.holding = false;
  gate.held.length = 0;
  gate.policies.length = 0;
  stop = startEntranceSfx();
});

afterEach(() => {
  stop();
  document.body.innerHTML = "";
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
    start(element(), "flickerIn");

    expect(vi.mocked(playSfx).mock.calls).toEqual([["flicker"]]);
  });

  it("plays each held sound once when the gate lets them through", () => {
    gate.holding = true;
    start(element());
    start(element(), "flickerIn");
    start(element(), "flickerIn");
    land();

    expect(vi.mocked(playSfx).mock.calls).toEqual([["fadeUp"], ["flicker"]]);
  });

  it("leaves the gate to drop the sound when the entrance is declined", () => {
    start(element());

    expect(gate.policies).toEqual([{ declined: "drop" }]);
  });

  it("stays silent for a zero-duration hold", () => {
    start(element(0));

    expect(playSfx).not.toHaveBeenCalled();
  });

  it("plays once for the entrances the gate held", () => {
    gate.holding = true;
    start(element());
    start(element());

    expect(playSfx).not.toHaveBeenCalled();

    land();

    expect(playSfx).toHaveBeenCalledTimes(1);
  });

  it("drops a held sound when the page is left before the gate lets it through", () => {
    gate.holding = true;
    start(element());
    stop();
    land();

    expect(playSfx).not.toHaveBeenCalled();
  });

  it("stops listening once cleaned up", () => {
    stop();
    start(element());

    expect(playSfx).not.toHaveBeenCalled();
  });
});
