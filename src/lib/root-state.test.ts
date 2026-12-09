// @vitest-environment happy-dom
import {
  carryRootState,
  forgetAllVisits,
  forgetVisit,
  markMotionSkipped,
  recordVisit,
  VISIT_SCRIPT,
  visitPath,
} from "@lib/root-state";
import { runInNewContext } from "node:vm";
import { beforeEach, describe, expect, it } from "vite-plus/test";

function nextDocument() {
  return document.implementation.createHTMLDocument("next");
}

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  delete document.documentElement.dataset.motion;
});

function runVisitScript(pathname: string) {
  history.replaceState(null, "", pathname);
  delete document.documentElement.dataset.motion;
  runInNewContext(VISIT_SCRIPT, { location, sessionStorage, document });
  return document.documentElement.dataset.motion;
}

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

describe("the before-paint visit script", () => {
  it.each(["/", "/about", "/about/", "/posts/a//"])("agrees with recordVisit on %s", (path) => {
    expect(runVisitScript(path)).toBeUndefined();
    expect(recordVisit(path)).toBe(true);
    expect(runVisitScript(path.endsWith("/") ? visitPath(path) : `${path}/`)).toBe("revisit");

    sessionStorage.clear();
    expect(recordVisit(path)).toBe(false);
    expect(runVisitScript(path)).toBe("revisit");
  });

  it("keeps the visits it cannot read out of the record, as recordVisit does", () => {
    sessionStorage.setItem("visited-pages", JSON.stringify([1, "/cv"]));
    runVisitScript("/about");
    expect(JSON.parse(sessionStorage.getItem("visited-pages") ?? "")).toEqual(["/cv", "/about"]);
    expect(runVisitScript("/cv/")).toBe("revisit");
  });
});

describe("markMotionSkipped", () => {
  it("marks the page skipped", () => {
    markMotionSkipped(document);
    expect(document.documentElement.dataset.motion).toBe("skipped");
  });
});
