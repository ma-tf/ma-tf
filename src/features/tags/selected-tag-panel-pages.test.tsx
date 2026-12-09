// @vitest-environment happy-dom
import type { PlainPost } from "@features/blog/post-data";

import { SelectedTagPanel } from "@features/tags/selected-tag-panel";
import { playSfx } from "@lib/sfx";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("@lib/sfx", () => ({ playSfx: vi.fn() }));

const posts: PlainPost[] = Array.from({ length: 12 }, (_, index) => ({
  slug: `post-${index}`,
  title: `Post ${index}`,
  description: "A description",
  publicationDate: `2026-${String(12 - index).padStart(2, "0")}-01T00:00:00.000Z`,
}));

let root: Root | undefined;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  vi.mocked(playSfx).mockClear();
});

function mount() {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root?.render(<SelectedTagPanel selected={null} postsByTag={{}} allPosts={posts} />));
  const press = (label: string) =>
    act(() => document.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)?.click());
  const months = () => [...document.querySelectorAll<HTMLElement>("section")];
  return { press, months };
}

describe("tag posts pagination", () => {
  it("sounds the fade-up once per page change, as the first month slides in", () => {
    const { press, months } = mount();
    const start = (month: HTMLElement | undefined) =>
      act(() => {
        month?.dispatchEvent(new AnimationEvent("animationstart", { bubbles: true }));
      });

    start(months()[0]);
    expect(playSfx).not.toHaveBeenCalled();

    press("Next page");
    for (const month of months()) start(month);

    expect(vi.mocked(playSfx).mock.calls).toEqual([["fadeUp"]]);
  });

  it("leaves the months to the entrance before any page change", () => {
    const { months } = mount();

    expect(months().some((month) => month.classList.contains("animate-paginate"))).toBe(false);
  });

  it("slides each month in from the side it turns to, one after another", () => {
    const { press, months } = mount();

    press("Next page");
    expect(
      months().map((month) => [
        month.classList.contains("animate-paginate"),
        month.style.getPropertyValue("--delay"),
        month.style.getPropertyValue("--paginate-from"),
      ]),
    ).toEqual([
      [true, "0ms", "12px"],
      [true, "50ms", "12px"],
    ]);

    press("Previous page");
    expect(
      new Set(months().map((month) => month.style.getPropertyValue("--paginate-from"))),
    ).toEqual(new Set(["-12px"]));
  });
});
