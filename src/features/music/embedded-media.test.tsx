import { BandcampEmbed, MixcloudEmbed } from "@features/music/embedded-media";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

const render = () => renderToStaticMarkup(<BandcampEmbed albumId="1" title="An album" />);

describe("BandcampEmbed", () => {
  it("shows a skeleton behind the player until it loads", () => {
    const html = render();

    expect(html).toMatch(/<div [^>]*data-slot="skeleton"[^>]*><\/div><iframe/);
  });

  it("stacks the player above the skeleton", () => {
    const html = render();

    expect(html).toMatch(/<iframe class="relative /);
  });

  it("plays no hover sound over the cover", () => {
    expect(render()).not.toContain("data-sfx");
  });

  it("renders the player without children so it hydrates cleanly", () => {
    expect(render()).toMatch(/<iframe [^>]*><\/iframe>/);
  });
});

describe("MixcloudEmbed", () => {
  it("plays no hover sound over the cover", () => {
    const html = renderToStaticMarkup(
      <MixcloudEmbed feed="%2Fa%2F" title="A mix" artworkSrc="https://example.com/a.webp" />,
    );

    expect(html).not.toContain("data-sfx");
  });
});
