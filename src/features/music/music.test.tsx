import {
  MusicBackdrop,
  MusicColumn,
  MusicDescription,
  MusicNavigation,
  MusicWalkman,
} from "@features/music/music";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

const millisecondsOf = (html: string, property: string) =>
  [...html.matchAll(new RegExp(`${property}:(\\d+)ms`, "g"))].map(([, ms]) => Number(ms));

describe("Music", () => {
  it("staggers the section navigation", () => {
    const html = renderToStaticMarkup(<MusicNavigation />);

    expect(millisecondsOf(html, "--delay")).toEqual([250, 300, 350, 400, 450, 500]);
    expect(html).not.toContain("animate-fade-in");
  });

  it("flickers the backdrop in, separator included", () => {
    const html = renderToStaticMarkup(<MusicBackdrop />);

    expect(html).toContain('aria-hidden="true"');
    expect(html).toMatch(/class="[^"]*animate-fade-in[^"]*lg:border-l lg:border-foreground/);
  });

  it("offsets each column left to right and holds the last offset", () => {
    const html = [0, 1, 2, 5]
      .map((index) => renderToStaticMarkup(<MusicColumn index={index} />))
      .join("");

    expect(millisecondsOf(html, "--entrance-stagger")).toEqual([0, 150, 300, 300]);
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
