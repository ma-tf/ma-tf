import { VignettesIndex } from "@features/vignettes/vignettes-index";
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

    const staggers = [...html.matchAll(/--entrance-stagger:(\d+)ms/g)].map(([, ms]) => Number(ms));

    expect(staggers).toEqual([0, 50, 100, 150, 200, 250, 300, 350, 400, 400]);
  });

  it("staggers the section navigation", () => {
    const html = render();

    const delays = [...html.matchAll(/--delay:(\d+)ms/g)].map(([, ms]) => Number(ms));

    expect(delays).toEqual([1700, 1750, 1800, 1850, 1900, 1950]);
  });
});
