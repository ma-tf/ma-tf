// @vitest-environment happy-dom
import { onEveryPage } from "@lib/page-lifecycle";
import { describe, expect, it, vi } from "vite-plus/test";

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
