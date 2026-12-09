import {
  MusicBackdrop,
  MusicColumn,
  MusicDescription,
  MusicNavigation,
  MusicWalkman,
} from "@features/music/music";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

describe("Music", () => {
  it("staggers the section navigation", () => {
    const html = renderToStaticMarkup(<MusicNavigation />);

    expect(html).toContain("animate-fade-up animation-delay-250");
    expect(html).toContain("animate-fade-up animation-delay-400");
    expect(html).not.toContain("animate-fade-in");
  });

  it("flickers the backdrop in, separator included", () => {
    const html = renderToStaticMarkup(<MusicBackdrop />);

    expect(html).toContain('aria-hidden="true"');
    expect(html).toMatch(/class="[^"]*animate-fade-in[^"]*lg:border-l lg:border-foreground/);
  });

  it("offsets each column left to right and holds the last offset", () => {
    expect(renderToStaticMarkup(<MusicColumn index={0} />)).toContain("animation-stagger-0");
    expect(renderToStaticMarkup(<MusicColumn index={1} />)).toContain("animation-stagger-150");
    expect(renderToStaticMarkup(<MusicColumn index={5} />)).toContain("animation-stagger-300");
  });

  it("offers each paragraph to the fold", () => {
    const html = renderToStaticMarkup(
      <MusicDescription className="animate-fade-up animation-delay-750">text</MusicDescription>,
    );

    expect(html).toContain('data-fold=""');
    expect(html).toContain("animate-fade-up animation-delay-750");
  });

  it("offers the Walkman to the fold with its entrance", () => {
    const html = renderToStaticMarkup(<MusicWalkman />);

    expect(html).toMatch(/<button [^>]*data-fold=""/);
    expect(html).toContain("animate-fade-up-16/300 animation-delay-1400");
  });
});
