// @vitest-environment happy-dom
import { HomePage } from "@features/home/home";
import { DEFAULT_PLACEMENT } from "@features/home/runtime/fragment-placement";
import { SphereBackdrop } from "@features/home/sphere";
import { linkTarget } from "@features/vignettes/vignettes-redirect";
import { HOME_TITLE_LETTERS, HOME_TITLE_START_MS, HOME_TITLE_STEP_MS } from "@lib/home-load";
import { sections } from "@lib/page-inventory";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

function visibleText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (node instanceof Element && node.getAttribute("aria-hidden") === "true") return "";
  return Array.from(node.childNodes).map(visibleText).join("");
}

describe("HomePage title glyphs", () => {
  const titles = ["Blog", "Projects", "Photography", "Vignettes", "Graphics", "Music"];

  it("splits every title into globally indexed letters", () => {
    document.body.innerHTML = renderToStaticMarkup(<HomePage />);
    const glyphs = Array.from(document.querySelectorAll<HTMLElement>("[data-title] [data-glyph]"));

    expect(document.querySelectorAll("[data-title]")).toHaveLength(sections.length);
    expect(glyphs).toHaveLength(HOME_TITLE_LETTERS);
    expect(glyphs.map((glyph) => Number(glyph.dataset.glyphIndex))).toEqual(
      glyphs.map((_, index) => index),
    );
    expect(glyphs.map((glyph) => glyph.dataset.glyph).join("")).toBe(titles.join(""));
    expect(glyphs.every((glyph) => glyph.textContent === glyph.dataset.glyph)).toBe(true);

    const projects = document.querySelector('a[href="/projects"]');
    const first = projects?.querySelector<HTMLElement>("[data-glyph]");
    expect(first?.dataset.glyphIndex).toBe("4");
  });

  it("keeps each title link's accessible name the plain word", () => {
    document.body.innerHTML = renderToStaticMarkup(<HomePage />);
    const links = Array.from(document.querySelectorAll("[data-title] a"));

    expect(links.map((link) => visibleText(link).trim())).toEqual(titles);
  });

  it("links each title to its section, Vignettes past its redirect", () => {
    document.body.innerHTML = renderToStaticMarkup(<HomePage />);
    const hrefs = Array.from(document.querySelectorAll("[data-title] a"), (link) =>
      link.getAttribute("href"),
    );

    expect(hrefs).toEqual(sections.map(({ path }) => linkTarget(path)));
    expect(hrefs).toContain(linkTarget("/vignettes"));
    expect(hrefs).not.toContain("/vignettes");
  });
});

describe("HomePage decorators", () => {
  it("leaves the sphere to the shared backdrop", () => {
    const html = renderToStaticMarkup(<HomePage />);

    expect(html).not.toContain("data-sphere-grid");
    expect(html).not.toContain('data-grid=""');
  });

  it("leaves the sphere drawing to the client driver on two empty canvases", () => {
    document.body.innerHTML = renderToStaticMarkup(<SphereBackdrop />);
    const backdrop = document.querySelector("[data-grid]");
    const canvases = Array.from(document.querySelectorAll("[data-grid] canvas[data-sphere-grid]"));

    expect(backdrop?.getAttribute("aria-hidden")).toBe("true");
    expect(canvases).toHaveLength(2);
    expect(canvases.map((canvas) => canvas.childNodes.length)).toEqual([0, 0]);
    expect(canvases[0]?.classList.contains("text-foreground/8")).toBe(true);
    expect(canvases[1]?.classList.contains("text-foreground/20")).toBe(true);
    expect(document.querySelector("svg, path, use")).toBeNull();
    expect(document.body.innerHTML).not.toContain("mask-depth-fog");
    expect(document.body.innerHTML).not.toContain("sphere-vector");
  });

  it("names the site in a visually hidden level-one heading", () => {
    const html = renderToStaticMarkup(<HomePage />);

    expect(html).toMatch(/<h1 class="sr-only">Matt Fehrenbach<\/h1>/);
  });

  it("keeps section numbers and indicators hidden without shifting titles", () => {
    const html = renderToStaticMarkup(<HomePage />);

    expect(html).toContain("section-number");
    expect(html).toContain("bg-foreground/30");
    expect(html).toContain("invisible");
    expect(html).toContain('href="/blog"');
    expect(html.match(/data-wire-landing/g)).toHaveLength(18);
    expect(html.match(/data-prev-led/g)).toHaveLength(2);
    expect(html).toContain("data-home-wires-front");
  });

  it("flickers only the title text and the red preview light", () => {
    const html = renderToStaticMarkup(<HomePage />);

    expect(html.match(/animate-fade-in/g)).toHaveLength(8);
    const delays = [...html.matchAll(/--delay:(\d+)ms/g)].map(([, ms]) => Number(ms));

    expect(delays).toEqual([400, 550, 700, 850, 1000, 1150]);
    expect(html).toContain("animation-delay-400");
    expect(html).not.toMatch(/animate-fade-in[^"]*bg-muted\/50|bg-muted\/50[^"]*animate-fade-in/);
  });

  it("gives every section its own row tilt and title flicker in load order", () => {
    document.body.innerHTML = renderToStaticMarkup(<HomePage />);
    const rows = Array.from(document.querySelectorAll<HTMLElement>("nav > .section"));

    expect(rows).toHaveLength(sections.length);
    rows.forEach((row, index) => {
      const flicker = row.querySelector<HTMLElement>("[data-title] a .animate-fade-in");
      expect(row.className).toMatch(/(^| )-?tilt-x-\d+ tilt-z-\d+/);
      expect(flicker?.style.getPropertyValue("--delay")).toBe(
        `${HOME_TITLE_START_MS + index * HOME_TITLE_STEP_MS}ms`,
      );
    });
  });

  it("lifts the bottom plate only for washes that carry an image", () => {
    const html = renderToStaticMarkup(<HomePage />);

    expect(html).not.toContain("data-preview-bottom:-translate-y-10");
  });

  it("freezes the mobile fan with a fixed composition width", () => {
    const html = renderToStaticMarkup(<HomePage />);

    expect(html).toContain("perspective-distant");
    expect(html).toContain("w-3xl shrink-0");
    expect(html).toContain("md:w-auto");
    expect(html).not.toContain("md:tilt-");
    expect(html).toContain("md:perspective-midrange");
    expect(html.match(/-translate-x-2/g)).toHaveLength(2);
    expect(html.match(/-translate-x-3/g)).toHaveLength(2);
    expect(html.match(/md:translate-x-0/g)).toHaveLength(4);
  });

  it("curves the section stack on one convex surface", () => {
    const html = renderToStaticMarkup(<HomePage />);

    expect(html.match(/-tilt-x-19/g)).toHaveLength(1);
    expect(html.match(/tilt-x-19/g)).toHaveLength(2);
    expect(html.match(/tilt-z-53/g)).toHaveLength(2);
    expect(html.match(/tilt-z-19/g)).toHaveLength(2);
    expect(html.match(/tilt-z-2/g)).toHaveLength(2);
    expect(html.match(/tilt-z-14/g)).toHaveLength(1);
    expect(html.match(/-tilt-y-6/g)).toHaveLength(1);
  });

  it("swipes preview images on one screen without cropping them", () => {
    const html = renderToStaticMarkup(<HomePage />);

    expect(html).toContain("data-prev-screen");
    expect(html).toContain("data-prev-loading");
    expect(html.match(/data-prev-image=/g)).toHaveLength(6);
    expect(html).not.toContain("transition-[display]");
    expect(html).toContain("object-contain");
    expect(html.match(/animate-scanline/g)).toHaveLength(1);
    expect(html.match(/crt-mask/g)).toHaveLength(1);
  });

  it("fades section photos to transparency rather than the page background", () => {
    const html = renderToStaticMarkup(<HomePage />);

    expect(html).not.toContain("bg-linear-to-r from-background");
  });

  it("gives every title four fragments to rotate through", () => {
    const html = renderToStaticMarkup(<HomePage />);

    for (const topic of ["emerald", "plum", "ember", "blue", "cyan", "taupe"]) {
      expect(html.match(new RegExp(`data-fragment-topic="${topic}"`, "g"))).toHaveLength(4);
    }
  });

  it("drifts the scene by depth", () => {
    const html = renderToStaticMarkup(<HomePage />);
    const count = (factor: string) =>
      html.match(new RegExp(`data-parallax="${factor}"`, "g")) ?? [];

    expect(html.match(/data-parallax=/g)).toHaveLength(15);
    expect(count("6")).toHaveLength(1);
    expect(count("10")).toHaveLength(6);
    expect(count("22")).toHaveLength(1);
    expect(count("24")).toHaveLength(1);
    expect(count("30")).toHaveLength(6);
  });

  it("renders the fragment layer hidden and decorative until placement", () => {
    const html = renderToStaticMarkup(<HomePage />);

    expect(html).toContain("data-home-fragments");
    expect(html).toContain('aria-hidden="true"');
    expect(html.match(/data-home-fragment="true"/g)).toHaveLength(24);
    expect(html.match(/data-fragments-avoid/g)).toHaveLength(13);
    expect(html).toContain("Notes, essays and changelogs");
    expect(html).toContain("w-56 font-mono text-2xs");
    expect(html).toContain("transition-opacity ease-in-out");
    expect(DEFAULT_PLACEMENT.width).toBe(224);
    expect(DEFAULT_PLACEMENT.height).toBe(120);
  });
});

describe("HomeCutLines", () => {
  it("hides the cut-line layer from assistive technology", () => {
    document.body.innerHTML = renderToStaticMarkup(<HomePage />);
    const layer = document.querySelector("[data-cut-lines]");

    expect(layer?.getAttribute("aria-hidden")).toBe("true");
    expect(layer?.className).toContain("pointer-events-none");
  });

  it("writes each band's text twice for a seamless loop", () => {
    document.body.innerHTML = renderToStaticMarkup(<HomePage />);
    const bands = Array.from(document.querySelectorAll("[data-cut-lines] [data-cut-line]"));

    expect(bands.length).toBeGreaterThanOrEqual(4);
    for (const band of bands) {
      const copies = Array.from(band.children, (copy) => copy.textContent);
      expect(copies).toHaveLength(2);
      expect(copies[0]).toBeTruthy();
      expect(copies[1]).toBe(copies[0]);
    }
  });

  it("alternates the top and bottom edges between bands", () => {
    document.body.innerHTML = renderToStaticMarkup(<HomePage />);
    const bands = Array.from(
      document.querySelectorAll<HTMLElement>("[data-cut-lines] [data-cut-line]"),
    );

    bands.forEach((band, index) => {
      const top = index % 2 === 0;
      expect(band.dataset.cutLine).toBe(top ? "top" : "bottom");
      expect(band.className).toContain(top ? "cut-line-top" : "cut-line-bottom");
      expect(band.className).toContain("animate-cut-line-drift-");
      expect(band.className.includes("direction-reverse")).toBe(!top);
    });
  });
});
