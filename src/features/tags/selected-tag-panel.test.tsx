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

const milliseconds = (tag: string, pattern: RegExp) => Number(pattern.exec(tag)?.[1] ?? 0);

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

  it("fades the panel nav links up one after another", () => {
    const html = render(null);

    const nav = html.slice(0, html.indexOf("</nav>"));
    const delays = [...nav.matchAll(/--delay:(\d+)ms/g)].map(([, ms]) => Number(ms));

    expect(delays).toEqual([2000, 2050, 2100, 2150, 2200, 2250]);
  });

  it("fades the title up after the nav links", () => {
    const html = render(null);

    expect(html).toMatch(
      /<h1 class="[^"]*animate-fade-up animation-delay-2000 md:animation-delay-2400"/,
    );
  });

  it("fades each month marker up and types its date, in order", () => {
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
      '<span class="inline-block animate-fade-up animation-delay-2150 md:animation-delay-2550">::</span>',
    );
    expect(html).toContain(
      '<span class="inline-block animate-fade-up animation-delay-2200 md:animation-delay-2600">::</span>',
    );
    expect(
      [...html.matchAll(/<span class="animate-fade-up-0\/1[^>]*>/g)].map(
        ([tag]) =>
          milliseconds(tag, /--delay:(\d+)ms/) +
          milliseconds(tag, /(?:animation-stagger-|--entrance-stagger:)(\d+)/),
      ),
    ).toEqual([3500, 3530, 3560, 3590, 3620, 3650, 3680, 3710, 3740, 3770, 3800, 3830, 3860, 3890]);
    expect(html).not.toMatch(/<a class="[^"]*animate-fade-in[^"]*" href="\/posts\//);
  });

  it("fades each month's posts up together, in order, once the dates are typed", () => {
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

    expect(html.match(/<ul class="[^"]*animate-fade-up" style="--delay:(\d+)ms"/g)).toEqual([
      '<ul class="flex min-w-0 flex-col gap-2 animate-fade-up" style="--delay:3920ms"',
      '<ul class="flex min-w-0 flex-col gap-2 animate-fade-up" style="--delay:3970ms"',
    ]);
    expect(html).not.toMatch(/<li [^>]*animate-fade-up/);
  });

  it("fades the pagination up once the last month has landed", () => {
    const html = render(null);

    expect(html).toMatch(
      /<nav aria-label="Tag posts pages" class="[^"]*animate-fade-up" style="--delay:3860ms"/,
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
