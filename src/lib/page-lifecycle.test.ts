import { onEveryPage } from "@lib/page-lifecycle";
import { describe, expect, it, vi } from "vite-plus/test";

const root = () => new EventTarget() as unknown as Document;
const swap = (target: EventTarget) => target.dispatchEvent(new Event("astro:before-swap"));
const load = (target: EventTarget) => target.dispatchEvent(new Event("astro:page-load"));

describe("onEveryPage", () => {
  it("starts at once and ignores the page load of the same document", () => {
    const target = root();
    const start = vi.fn();
    const dispose = onEveryPage(start, target);
    load(target);

    expect(start).toHaveBeenCalledOnce();
    dispose();
  });

  it("cleans up before the swap and restarts once the next page loads", () => {
    const target = root();
    const stop = vi.fn();
    const start = vi.fn(() => stop);
    const dispose = onEveryPage(start, target);

    swap(target);
    expect(stop).toHaveBeenCalledOnce();
    expect(start).toHaveBeenCalledOnce();

    load(target);
    load(target);
    expect(start).toHaveBeenCalledTimes(2);
    dispose();
  });

  it("stops listening and cleans up when disposed", () => {
    const target = root();
    const stop = vi.fn();
    const start = vi.fn(() => stop);
    onEveryPage(start, target)();

    expect(stop).toHaveBeenCalledOnce();
    swap(target);
    load(target);
    expect(start).toHaveBeenCalledOnce();
    expect(stop).toHaveBeenCalledOnce();
  });
});
