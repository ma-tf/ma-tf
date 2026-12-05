// @vitest-environment happy-dom
import {
  carryRootState,
  forgetAllVisits,
  forgetVisit,
  recordVisit,
  visitPath,
} from "@lib/root-state";
import { beforeEach, describe, expect, it } from "vite-plus/test";

function nextDocument() {
  return document.implementation.createHTMLDocument("next");
}

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

describe("visit records", () => {
  it("normalises trailing slashes", () => {
    expect(visitPath("/")).toBe("/");
    expect(visitPath("/about/")).toBe("/about");
  });

  it("reports a revisit only after the first visit", () => {
    expect(recordVisit("/about")).toBe(false);
    expect(recordVisit("/about/")).toBe(true);
  });

  it("forgets a visit so the next one replays", () => {
    recordVisit("/about");
    forgetVisit("/about");
    expect(recordVisit("/about")).toBe(false);
  });

  it("forgets every visit so each page replays", () => {
    recordVisit("/");
    recordVisit("/about");
    forgetAllVisits();
    expect(recordVisit("/")).toBe(false);
    expect(recordVisit("/about")).toBe(false);
  });

  it("treats unreadable storage as no visits", () => {
    sessionStorage.setItem("visited-pages", "{");
    expect(recordVisit("/")).toBe(false);
  });
});

describe("carryRootState", () => {
  it("carries the stored theme onto the incoming document", () => {
    localStorage.setItem("theme", "dark");
    const next = nextDocument();
    carryRootState(next, new URL("https://m4t.tf/about"));
    expect(next.documentElement.classList.contains("dark")).toBe(true);

    localStorage.setItem("theme", "light");
    const light = nextDocument();
    light.documentElement.classList.add("dark");
    carryRootState(light, new URL("https://m4t.tf/about"));
    expect(light.documentElement.classList.contains("dark")).toBe(false);
  });

  it("defaults to dark when no theme is stored", () => {
    const next = nextDocument();
    carryRootState(next, new URL("https://m4t.tf/about"));
    expect(next.documentElement.classList.contains("dark")).toBe(true);
  });

  it("marks a returning page as a revisit and a new page as fresh", () => {
    const first = nextDocument();
    carryRootState(first, new URL("https://m4t.tf/cv"));
    expect(first.documentElement.dataset.motion).toBeUndefined();

    const again = nextDocument();
    carryRootState(again, new URL("https://m4t.tf/cv"));
    expect(again.documentElement.dataset.motion).toBe("revisit");
  });
});
