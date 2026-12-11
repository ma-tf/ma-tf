import { markdownTwinPath, pagePathOfTwin } from "@lib/markdown-twin";
import { describe, expect, it } from "vite-plus/test";

describe("markdown twin paths", () => {
  it.each([
    ["/", "/index.md"],
    ["/about", "/about.md"],
    ["/about/", "/about.md"],
    ["/posts/a-post", "/posts/a-post.md"],
  ])("maps the page %s to %s", (page, twin) => {
    expect(markdownTwinPath(page)).toBe(twin);
  });

  it.each([
    ["/index.md", "/"],
    ["/about.md", "/about"],
    ["/posts/a-post.md", "/posts/a-post"],
    ["/.md", "/"],
  ])("maps the twin %s back to %s", (twin, page) => {
    expect(pagePathOfTwin(twin)).toBe(page);
  });
});
