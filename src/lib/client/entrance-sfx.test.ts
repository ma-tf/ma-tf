import { startEntranceSfx } from "@lib/client/entrance-sfx";
import { playSfx } from "@lib/sfx";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("@lib/sfx", () => ({ playSfx: vi.fn() }));

type Policy = { declined: string; dropped?: () => void };

const gate = vi.hoisted(() => ({
  holding: false,
  declined: false,
  held: [] as (() => void)[],
  policies: [] as string[],
}));

vi.mock("@lib/client/entrance", () => ({
  gateEntrance: (start: () => void, policy: Policy) => {
    gate.policies.push(policy.declined);
    const run = () => (gate.declined ? policy.dropped?.() : start());
    if (!gate.holding) {
      run();
      return () => {};
    }
    let live = true;
    gate.held.push(() => {
      if (live) run();
    });
    return () => {
      live = false;
    };
  },
}));

class FakeTarget extends EventTarget {
  private duration: number;

  constructor(duration = 150) {
    super();
    this.duration = duration;
  }

  getAnimations() {
    return [
      { animationName: "fadeUpFade", effect: { getTiming: () => ({ duration: this.duration }) } },
      { animationName: "fadeUpMove", effect: { getTiming: () => ({ duration: this.duration }) } },
    ];
  }
}

function land() {
  gate.holding = false;
  for (const start of gate.held.splice(0)) start();
}

let stop: () => void = () => {};
let root: EventTarget;

function element(duration = 150) {
  return new FakeTarget(duration);
}

function start(target: FakeTarget, animationName = "fadeUpFade") {
  const event = new Event("animationstart");
  Object.defineProperty(event, "target", { value: target });
  Object.defineProperty(event, "animationName", { value: animationName });
  root.dispatchEvent(event);
}

beforeEach(() => {
  vi.mocked(playSfx).mockClear();
  gate.holding = false;
  gate.declined = false;
  gate.held.length = 0;
  gate.policies.length = 0;
  root = new EventTarget();
  stop = startEntranceSfx(root as unknown as Document);
});

afterEach(() => {
  stop();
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

    expect(gate.policies).toEqual(["drop"]);
  });

  it("keeps nothing owed for a sound the gate drops at once", () => {
    gate.declined = true;
    start(element());
    gate.declined = false;
    start(element());

    expect(vi.mocked(playSfx).mock.calls).toEqual([["fadeUp"]]);
  });

  it("keeps nothing owed for a held sound the gate drops on landing", () => {
    gate.holding = true;
    start(element());
    gate.declined = true;
    land();
    gate.declined = false;
    start(element());

    expect(vi.mocked(playSfx).mock.calls).toEqual([["fadeUp"]]);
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
