import { Header } from "@components/header";
// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("astro:transitions/client", () => ({ navigate: vi.fn() }));

const props = {
  pages: [
    { label: "CV", href: "/cv" },
    { label: "About", href: "/about" },
  ],
  email: "hello@example.com",
  github: "https://github.com/example",
  linkedin: "https://linkedin.com/in/example",
};

describe("Header chrome", () => {
  it("keeps the top-left plate inset where the CV chip exists", () => {
    const html = renderToStaticMarkup(<Header currentPath="/" {...props} />);

    expect(html).toContain("md:before:-left-41.5");
    expect(html).not.toContain("md:before:-left-48.5");
    expect(html).toContain('aria-label="CV"');
  });

  it("shifts the top-left plate by the omitted CV chip on the CV page", () => {
    const html = renderToStaticMarkup(<Header currentPath="/cv" {...props} />);

    expect(html).toContain("md:before:-left-48.5");
    expect(html).not.toContain("md:before:-left-41.5");
    expect(html).not.toContain('aria-label="CV"');
  });

  it("mounts the looping audio control", () => {
    const html = renderToStaticMarkup(<Header currentPath="/" {...props} />);

    expect(html).toContain('aria-label="Music volume"');
    expect(html).toContain('aria-label="Play music"');
  });

  it("omits the CV chip and keeps the shifted plate when the pages leave the CV out", () => {
    const html = renderToStaticMarkup(
      <Header currentPath="/" {...props} pages={[{ label: "About", href: "/about" }]} />,
    );

    expect(html).not.toContain('aria-label="CV"');
    expect(html).not.toContain('href="/cv"');
    expect(html).toContain("md:before:-left-48.5");
  });

  it("renders the sound effects toggle", () => {
    const html = renderToStaticMarkup(<Header currentPath="/" {...props} />);

    expect(html).toContain('aria-label="Mute sound effects"');
  });
});

const MOTION_BLOCKS = /^@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?^\}/gm;

describe("Header mobile menu", () => {
  const menuOf = (html: string) => html.slice(html.indexOf('id="mobile-menu"'));

  it("leads the menu with CV and GitHub", () => {
    const menu = menuOf(renderToStaticMarkup(<Header currentPath="/" {...props} />));

    expect(menu.indexOf('href="/cv"')).toBeGreaterThan(-1);
    expect(menu.indexOf('href="/cv"')).toBeLessThan(
      menu.indexOf('href="https://github.com/example"'),
    );
    expect(menu.indexOf('href="https://github.com/example"')).toBeLessThan(
      menu.indexOf('href="/about"'),
    );
  });

  it("omits CV from the menu on the CV page", () => {
    const menu = menuOf(renderToStaticMarkup(<Header currentPath="/cv" {...props} />));

    expect(menu).not.toContain('href="/cv"');
    expect(menu).toContain('href="https://github.com/example"');
  });

  it("is collapsed without a transition for the whole of a flight", () => {
    const style = document.createElement("style");
    style.textContent = (
      readFileSync("src/styles/global.css", "utf8").match(MOTION_BLOCKS) ?? []
    ).join("\n");
    document.head.append(style);
    const collapseFor = (flight?: string) => {
      if (flight) document.documentElement.dataset.flight = flight;
      document.body.innerHTML = '<div id="mobile-menu"></div>';
      const menu = document.getElementById("mobile-menu") as HTMLElement;
      const { gridTemplateRows, transition } = getComputedStyle(menu);
      delete document.documentElement.dataset.flight;
      return { gridTemplateRows, transition };
    };
    const resting = collapseFor();
    const flying = collapseFor("right");

    style.remove();
    expect(resting.gridTemplateRows).not.toBe("0fr");
    expect(flying).toEqual({ gridTemplateRows: "0fr", transition: "none" });
  });
});
