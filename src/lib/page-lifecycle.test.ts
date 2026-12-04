// @vitest-environment happy-dom
import { afterFlight, onEveryPage } from "@lib/page-lifecycle";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

const swap = () => document.dispatchEvent(new Event("astro:before-swap"));
const load = () => document.dispatchEvent(new Event("astro:page-load"));

describe("onEveryPage", () => {
  it("starts at once and ignores the page load of the same document", () => {
    const start = vi.fn();
    const dispose = onEveryPage(start);
    load();

    expect(start).toHaveBeenCalledOnce();
    dispose();
  });

  it("cleans up before the swap and restarts once the next page loads", () => {
    const stop = vi.fn();
    const start = vi.fn(() => stop);
    const dispose = onEveryPage(start);

    swap();
    expect(stop).toHaveBeenCalledOnce();
    expect(start).toHaveBeenCalledOnce();

    load();
    load();
    expect(start).toHaveBeenCalledTimes(2);
    dispose();
  });

  it("stops listening and cleans up when disposed", () => {
    const stop = vi.fn();
    const start = vi.fn(() => stop);
    onEveryPage(start)();

    expect(stop).toHaveBeenCalledOnce();
    swap();
    load();
    expect(start).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
  });
});

describe("afterFlight", () => {
  const html = () => document.documentElement;
  const mutations = () => new Promise((resolve) => setTimeout(resolve, 0));

  afterEach(() => {
    delete html().dataset.flight;
  });

  it("starts at once when no flight is under way", () => {
    const start = vi.fn();

    afterFlight(start);

    expect(start).toHaveBeenCalledOnce();
  });

  it("holds the start until the flight lands", async () => {
    html().dataset.flight = "right";
    const start = vi.fn();

    afterFlight(start);
    html().dataset.flight = "left";
    await mutations();
    expect(start).not.toHaveBeenCalled();

    delete html().dataset.flight;
    await mutations();
    expect(start).toHaveBeenCalledOnce();

    html().dataset.flight = "back";
    delete html().dataset.flight;
    await mutations();
    expect(start).toHaveBeenCalledOnce();
  });

  it("never starts once cancelled", async () => {
    html().dataset.flight = "pan";
    const start = vi.fn();

    afterFlight(start)();
    delete html().dataset.flight;
    await mutations();

    expect(start).not.toHaveBeenCalled();
  });
});
