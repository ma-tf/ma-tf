import type { PlainPost } from "@features/blog/post-data";

import { SelectedTagPanel } from "@features/tags/selected-tag-panel";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

const post: PlainPost = {
  slug: "a-post",
  title: "A post",
  description: "A description",
  publicationDate: "2026-11-01T00:00:00.000Z",
};

const posts = Array.from({ length: 11 }, (_, index) => ({
  ...post,
  slug: `post-${index}`,
  title: `Post ${index}`,
}));

const render = (selected: { tag: string; count: number } | null) =>
  renderToStaticMarkup(
    <SelectedTagPanel
      selected={selected}
      postsByTag={selected ? { [selected.tag]: [post] } : {}}
      allPosts={selected ? [post] : posts}
    />,
  );

describe("SelectedTagPanel", () => {
  it("renders the tag name as the page heading", () => {
    const html = render(null);

    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toMatch(/>blog<span[^>]*>\.<\/span><\/h1>/);
  });

  it("renders a selected tag as the page heading", () => {
    const html = render({ tag: "astro", count: 1 });

    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toMatch(/>astro<span[^>]*>\.<\/span><\/h1>/);
  });

  it("hides the panel nav on mobile and keeps the list in the page flow", () => {
    const html = render(null);

    expect(html).toContain("hidden items-center justify-end md:flex");
    expect(html).toContain("gap-4 md:overflow-y-auto");
    expect(html).toContain("min-h-11 items-center text-sm");
  });

  it("flickers the panel nav links in one after another", () => {
    const html = render(null);

    for (const delay of [2000, 2050, 2100, 2150]) {
      expect(html).toContain(`animate-fade-in animation-delay-${delay}`);
    }
  });

  it("flickers the title in after the nav links", () => {
    const html = render(null);

    expect(html).toMatch(/<h1 class="[^"]*animate-fade-in animation-delay-2200"/);
  });

  it("flickers each month marker in and types its date, in order", () => {
    const html = renderToStaticMarkup(
      <SelectedTagPanel
        selected={null}
        postsByTag={{}}
        allPosts={[
          { ...post, slug: "november", publicationDate: "2026-11-01T00:00:00.000Z" },
          { ...post, slug: "october", publicationDate: "2026-10-01T00:00:00.000Z" },
        ]}
      />,
    );

    expect(html).toContain(
      '<span class="animate-fade-in animation-delay-2050">::</span> <span class="animate-fade-up-0/1 animation-delay-3500 animation-stagger-0">2</span>',
    );
    expect(html).toContain(
      '<span class="animate-fade-up-0/1 animation-delay-3500 animation-stagger-180">1</span></span>',
    );
    expect(html).toContain(
      '<span class="animate-fade-in animation-delay-2100">::</span> <span class="animate-fade-up-0/1 animation-delay-3710 animation-stagger-0">2</span>',
    );
    expect(html).not.toMatch(/<a class="[^"]*animate-fade-in[^"]*" href="\/posts\//);
  });

  it("animates the post rows up, in order, once the dates are typed", () => {
    const html = renderToStaticMarkup(
      <SelectedTagPanel
        selected={null}
        postsByTag={{}}
        allPosts={[
          { ...post, slug: "november", publicationDate: "2026-11-01T00:00:00.000Z" },
          { ...post, slug: "october", publicationDate: "2026-10-01T00:00:00.000Z" },
          { ...post, slug: "october-too", publicationDate: "2026-10-02T00:00:00.000Z" },
        ]}
      />,
    );

    expect(
      html.match(/<li [^>]*class="[^"]*animate-fade-up[^"]*"[^>]*style="--delay:(\d+)ms"/g),
    ).toHaveLength(3);
    expect(html).toContain('style="--delay:3920ms"');
    expect(html).toContain('style="--delay:3970ms"');
    expect(html).toContain('style="--delay:4020ms"');
  });

  it("fades the pagination up once the last row has landed", () => {
    const html = render(null);

    expect(html).toMatch(
      /<nav aria-label="Tag posts pages" class="[^"]*animate-fade-up" style="--delay:4310ms"/,
    );
  });

  it("renders pagination as buttons with labels", () => {
    const html = render(null);

    expect(html).toContain('aria-label="Previous page"');
    expect(html).toContain('aria-label="Next page"');
    expect(html).toContain('type="button"');
    expect(html).toContain("disabled");
  });
});
