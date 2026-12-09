import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const stops = new Map<string, ReturnType<typeof vi.fn>>();
const loopSfx = vi.fn((name: string) => {
  const stop = vi.fn();
  stops.set(name, stop);
  return stop;
});

const loopSeconds = vi.fn((name: string) => (name === "resolve" ? 0.25 : undefined));

vi.mock("@lib/sfx", () => ({ loopSeconds, loopSfx }));

beforeEach(() => {
  vi.resetModules();
  loopSfx.mockClear();
  stops.clear();
});

describe("holdLoopSfx", () => {
  it("starts one loop for overlapping holds and stops it when the last is released", async () => {
    const { holdLoopSfx } = await import("@lib/loop-sfx");

    const title = holdLoopSfx("resolve");
    const fragment = holdLoopSfx("resolve");

    expect(loopSfx).toHaveBeenCalledTimes(1);
    expect(loopSfx).toHaveBeenCalledWith("resolve");

    title();
    title();

    expect(stops.get("resolve")).not.toHaveBeenCalled();

    fragment();

    expect(stops.get("resolve")).toHaveBeenCalledTimes(1);
  });

  it("starts a fresh loop once every hold has been released", async () => {
    const { holdLoopSfx } = await import("@lib/loop-sfx");

    holdLoopSfx("resolve")();
    holdLoopSfx("resolve")();

    expect(loopSfx).toHaveBeenCalledTimes(2);
  });

  it("counts each sound on its own", async () => {
    const { holdLoopSfx } = await import("@lib/loop-sfx");

    const resolve = holdLoopSfx("resolve");
    const typing = holdLoopSfx("typewriter");

    expect(loopSfx.mock.calls).toEqual([["resolve"], ["typewriter"]]);

    typing();

    expect(stops.get("typewriter")).toHaveBeenCalledTimes(1);
    expect(stops.get("resolve")).not.toHaveBeenCalled();

    resolve();

    expect(stops.get("resolve")).toHaveBeenCalledTimes(1);
  });
});

describe("loopMs", () => {
  it("gives a loop's length in milliseconds", async () => {
    const { loopMs } = await import("@lib/loop-sfx");

    expect(loopMs("resolve")).toBe(250);
    expect(loopMs("typewriter")).toBe(0);
  });
});
