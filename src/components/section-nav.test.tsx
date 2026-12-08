import { SectionNav } from "@components/section-nav";
import { sectionLinks, type PerSection } from "@lib/page-inventory";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

const DELAYS: PerSection<string> = [
  "animation-delay-100",
  "animation-delay-200",
  "animation-delay-300",
  "animation-delay-400",
  "animation-delay-500",
  "animation-delay-600",
];

describe("SectionNav", () => {
  it("labels the nav and links every section from the path", () => {
    const html = renderToStaticMarkup(<SectionNav path="/music" className="flex" />);

    expect(html).toMatch(/^<nav aria-label="Section navigation" class="flex">/);
    for (const { href } of sectionLinks("/music")) {
      expect(html).toContain(`href="${href}"`);
    }
  });

  it("gives each link the entrance and its own delay", () => {
    const html = renderToStaticMarkup(
      <SectionNav path="/music" entrance="animate-fade-in" delays={DELAYS} />,
    );

    sectionLinks("/music").forEach((_, index) => {
      expect(html).toContain(`animate-fade-in ${DELAYS[index]}`);
    });
  });
});
