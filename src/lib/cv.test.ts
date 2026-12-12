import { resources } from "@features/discovery/catalog";
import { buildLlmsTxt } from "@features/discovery/documents/llms";
import { askSamples } from "@features/faq/ask-samples";
import { listResources } from "@features/mcp/read";
import { cvPublished, isCvUrl, withoutCv } from "@lib/cv";
import { siteNavLinks } from "@lib/page-inventory";
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("@lib/feature-flags", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@lib/feature-flags")>()),
  privacyMode: false,
}));

describe("the CV outside privacy mode", () => {
  it("is published and linked from the navigation and discovery documents", () => {
    expect(cvPublished).toBe(true);
    expect(siteNavLinks.map(({ href }) => href)).toContain("/cv");
    expect(resources.map(({ path }) => path)).toContain("/cv/llms.txt");
    expect(buildLlmsTxt()).toContain("https://m4t.tf/cv/llms.txt");
  });

  it("serves the CV and its guide as MCP resources", () => {
    const uris = listResources().map(({ uri }) => uri);

    expect(uris).toContain("https://m4t.tf/cv");
    expect(uris).toContain("https://m4t.tf/cv/llms.txt");
  });

  it("suggests asking where the CV is in the Ask placeholder", () => {
    expect(askSamples).toContain("Where is your CV?");
  });

  it("leaves served text untouched", () => {
    const text = "[CV](/cv)[GitHub](https://github.com/ma-tf)\n\nRead the [CV](/cv) page.";

    expect(withoutCv(text)).toBe(text);
  });

  it("recognises the CV page, its guide, its PDF and its markdown twin", () => {
    expect(["/cv", "/cv/llms.txt", "/cv.pdf", "/cv.md", "https://m4t.tf/cv"].map(isCvUrl)).toEqual([
      true,
      true,
      true,
      true,
      true,
    ]);
    expect(["/", "/contact", "/cvs", "https://m4t.tf/about"].map(isCvUrl)).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });
});
