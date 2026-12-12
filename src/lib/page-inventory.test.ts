import { HOME_TITLE_GLYPH_OFFSETS, HOME_TITLE_LETTERS } from "@lib/home-load";
import {
  exploreLinks,
  mcpServerPagePath,
  pageAccent,
  pageOf,
  parentOf,
  placeOf,
  sectionLinks,
  sections,
  siteNavLinks,
  sitePages,
  type Place,
} from "@lib/page-inventory";
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("@lib/feature-flags", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@lib/feature-flags")>()),
  askEnabled: true,
}));

const SECTION_PATHS = ["/blog", "/projects", "/photography", "/vignettes", "/graphics", "/music"];
const section = (path: string, depth: 0 | 1 = 0): Place => ({
  kind: "section",
  turn: SECTION_PATHS.indexOf(path) / SECTION_PATHS.length,
  depth,
});
const row = (slot: number): Place => ({ kind: "row", slot });
const HOMEPAGE: Place = { kind: "homepage" };
const NOWHERE = ["/postscript", "/about/nothing", "/posts", "/blogger", "/404"];

describe("the page inventory", () => {
  it("gives every page a place and every section a page accent", () => {
    for (const page of sitePages) {
      expect(placeOf(page.path)).toBeDefined();
      expect(page.label.length).toBeGreaterThan(0);
      expect(page.description.length).toBeGreaterThan(0);
    }
    for (const { path, wash } of sections) {
      expect(pageAccent(path)).toBe(wash);
    }
  });

  it("puts each page at its own place", () => {
    const keys = sitePages.map(({ path }) => JSON.stringify(placeOf(path)));
    expect(new Set(keys).size).toBe(sitePages.length);
  });

  it("counts the homepage title letters from the section labels", () => {
    expect(HOME_TITLE_LETTERS).toBe(sections.map(({ label }) => label).join("").length);
    expect(HOME_TITLE_GLYPH_OFFSETS).toEqual([0, 4, 12, 23, 32, 40]);
  });
});

describe("placeOf", () => {
  it("puts the homepage at the centre and the sections round the ring in homepage order", () => {
    expect(placeOf("/")).toEqual(HOMEPAGE);
    expect(sections.map(({ path }) => path)).toEqual(SECTION_PATHS);
    for (const path of SECTION_PATHS) expect(placeOf(path)).toEqual(section(path));
  });

  it("puts section views on their section's sphere and posts one deeper in Blog's", () => {
    expect(placeOf("/blog/design")).toEqual(section("/blog"));
    expect(placeOf("/vignettes/first")).toEqual(section("/vignettes"));
    expect(placeOf("/posts/hello")).toEqual(section("/blog", 1));
  });

  it("lines CV up left of the homepage and the other supplementary pages right", () => {
    expect(placeOf("/cv")).toEqual(row(-1));
    expect(placeOf("/about")).toEqual(row(1));
    expect(placeOf("/contact")).toEqual(row(2));
    expect(placeOf("/privacy")).toEqual(row(3));
    expect(placeOf("/developers")).toEqual(row(4));
  });

  it("puts the MCP server page one step past Developers", () => {
    expect(placeOf(mcpServerPagePath)).toEqual(row(5));
  });

  it("gives a page outside the world no place", () => {
    for (const path of NOWHERE) expect(placeOf(path)).toBeUndefined();
  });
});

describe("pageAccent", () => {
  it("takes the section's accent on its views and subpages, and none outside the sections", () => {
    expect(pageAccent("/blog/design")).toBe("emerald");
    expect(pageAccent("/posts/hello")).toBe("emerald");
    expect(pageAccent("/projects")).toBe("plum");
    expect(pageAccent("/photography")).toBe("ember");
    expect(pageAccent("/vignettes/first")).toBe("blue");
    expect(pageAccent("/graphics")).toBe("cyan");
    expect(pageAccent("/music")).toBe("taupe");
    for (const path of ["/", "/about", "/cv", ...NOWHERE]) {
      expect(pageAccent(path)).toBeUndefined();
    }
  });
});

describe("links", () => {
  it("links each section page to the homepage and every other section", () => {
    for (const path of SECTION_PATHS) {
      expect(sectionLinks(path).map(({ href }) => href)).toEqual([
        "/",
        ...SECTION_PATHS.filter((other) => other !== path),
      ]);
    }
    expect(sectionLinks("/blog")[1]).toEqual({ label: "Projects", href: "/projects" });
  });

  it("gives every section page one link per section, so per-section tables line up", () => {
    for (const { path } of sections) expect(sectionLinks(path)).toHaveLength(sections.length);
  });

  it("keeps Projects and the MCP server page out of the site navigation and the explore links", () => {
    expect(siteNavLinks.map(({ label }) => label)).toEqual([
      "Home",
      "About",
      "CV",
      "Blog",
      "Photography",
      "Vignettes",
      "Graphics",
      "Music",
      "Contact",
      "Developers",
      "Privacy",
    ]);
    expect(exploreLinks.map(({ href }) => href)).toEqual(
      SECTION_PATHS.filter((path) => path !== "/projects"),
    );
    expect(pageOf(mcpServerPagePath)?.discoverable).toBe(true);
    expect(siteNavLinks.map(({ href }) => href)).not.toContain(mcpServerPagePath);
    expect(exploreLinks.map(({ href }) => href)).not.toContain(mcpServerPagePath);
  });
});

describe("parentOf", () => {
  it("names a page in the inventory as each parent", () => {
    for (const page of sitePages) {
      const parent = parentOf(page);
      if (parent) expect(sitePages).toContain(parent);
    }
  });

  it("gives top-level pages and sections no parent", () => {
    for (const path of ["/", "/developers", ...SECTION_PATHS]) {
      const page = pageOf(path);
      expect(page && parentOf(page)).toBeUndefined();
    }
  });
});

describe("pageOf", () => {
  it("finds each page by its own path", () => {
    for (const page of sitePages) expect(pageOf(page.path)).toBe(page);
  });

  it("finds a section for its views and Blog for its posts", () => {
    expect(pageOf("/blog/design")?.path).toBe("/blog");
    expect(pageOf("/vignettes/first")?.path).toBe("/vignettes");
    expect(pageOf("/posts/hello")?.path).toBe("/blog");
  });

  it("finds the MCP server page under Developers", () => {
    const page = pageOf(mcpServerPagePath);

    expect(page?.label).toBe("MCP server");
    expect(page && parentOf(page)).toBe(pageOf("/developers"));
  });

  it("finds nothing for paths outside the inventory", () => {
    for (const path of NOWHERE) expect(pageOf(path)).toBeUndefined();
  });
});
