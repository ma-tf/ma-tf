import { SectionNav } from "@components/section-nav";
import { linkTarget } from "@features/vignettes/vignettes-redirect";
import { sectionLinks } from "@lib/page-inventory";
import { stagger } from "@lib/stagger";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

const delaysOf = (html: string) =>
  [...html.matchAll(/--delay:(\d+)ms/g)].map(([, milliseconds]) => Number(milliseconds));

describe("SectionNav", () => {
  it("labels the nav and links every section from the path", () => {
    const html = renderToStaticMarkup(<SectionNav path="/music" className="flex" />);

    expect(html).toMatch(/^<nav aria-label="Section navigation" class="flex">/);
    for (const { href } of sectionLinks("/music")) {
      expect(html).toContain(`href="${linkTarget(href)}"`);
    }
  });

  it("links Vignettes past its redirect", () => {
    const html = renderToStaticMarkup(<SectionNav path="/music" />);

    expect(html).toContain(`href="${linkTarget("/vignettes")}"`);
    expect(html).not.toContain('href="/vignettes"');
  });

  it("gives each link the entrance and a delay one step after the last", () => {
    const html = renderToStaticMarkup(
      <SectionNav path="/music" entrance="animate-fade-in" delay={stagger(100, 75)} />,
    );

    expect(html.match(/animate-fade-in/g)).toHaveLength(sectionLinks("/music").length);
    expect(delaysOf(html)).toEqual([100, 175, 250, 325, 400, 475]);
  });

  it("leaves the links undelayed without a delay", () => {
    expect(delaysOf(renderToStaticMarkup(<SectionNav path="/music" />))).toEqual([]);
  });
});
