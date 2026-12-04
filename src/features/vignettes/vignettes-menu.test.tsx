import { VignettesIndex } from "@features/vignettes/vignettes-menu";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

const vignettes = Array.from({ length: 10 }, (_, index) => ({
  id: `vignette ${index}`,
  slug: `vignette-${index}`,
  summary: `summary ${index}`,
  playbackId: `playback-${index}`,
  order: index + 1,
  description: `description ${index}`,
  enabled: true,
}));

const render = () =>
  renderToStaticMarkup(<VignettesIndex vignettes={vignettes} activeVignette={vignettes[0]!} />);

describe("VignettesIndex", () => {
  it("offers each thumbnail to the fold at every width", () => {
    const html = render();

    expect(html.match(/<a [^>]*data-fold=""/g)).toHaveLength(10);
    expect(html).not.toContain("animate-reveal");
  });

  it("flickers each thumbnail in before its details fade up", () => {
    const html = render();

    expect(html).toContain("animate-fade-in animation-delay-1200");
    expect(html).toContain("animate-fade-up animation-delay-1450");
  });

  it("holds the thumbnail stagger at its last offset", () => {
    const html = render();

    expect(html.match(/--entrance-stagger:400ms/g)).toHaveLength(2);
  });

  it("staggers the section navigation", () => {
    const html = render();

    expect(html).toContain("animate-fade-in animation-delay-1700");
    expect(html).toContain("animate-fade-in animation-delay-1850");
  });
});
