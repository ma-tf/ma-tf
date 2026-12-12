import { Header } from "@components/header";
import { ask } from "@features/ask/ask";
import { resources } from "@features/discovery/catalog";
import {
  agentSkillMarkdown,
  agentSkillSummaries,
} from "@features/discovery/documents/agent-skills";
import { buildArd } from "@features/discovery/documents/ard";
import {
  buildApiLlmsTxt,
  buildCvLlmsTxt,
  buildDevelopersLlmsTxt,
  buildLlmsTxt,
} from "@features/discovery/documents/llms";
import { staticPages } from "@features/discovery/page-entries";
import { askSamples } from "@features/faq/ask-samples";
import { HomePage } from "@features/home/home";
import { serverInstructions } from "@features/mcp/identity";
import { listResources, readResource } from "@features/mcp/read";
import { pageDescriptionFor, siteIdentity, siteJsonLd } from "@features/seo/site-metadata";
import { cvPublished, withoutCv } from "@lib/cv";
import { sitePages, siteNavLinks } from "@lib/page-inventory";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("@lib/feature-flags", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@lib/feature-flags")>()),
  askEnabled: true,
  privacyMode: true,
}));

vi.mock("astro:transitions/client", () => ({ navigate: vi.fn() }));

const judged = vi.hoisted(() => ({ urls: [] as string[], contents: [] as string[] }));

vi.mock("@features/ask/typesafe-ai", () => ({
  judgeAskPages: vi.fn(async (_question: string, pages: { url: string; content: string }[]) => {
    judged.urls = pages.map(({ url }) => url);
    judged.contents = pages.map(({ content }) => content);
    return { pageRelevance: [], answerability: 0 };
  }),
}));

vi.mock("@features/ask/answer", () => ({ answerAsk: vi.fn() }));

vi.mock("@lib/server/wide-event", () => ({ enrich: vi.fn() }));

const fullName = /fehrenbach/i;

const cvLink = /\/cv(?![\w-])|cv\.pdf/i;

describe("privacy mode", () => {
  it("names the owner Matt F in the site identity and page descriptions", () => {
    expect(siteIdentity.name).toBe("Matt F");
    expect(siteIdentity.homeTitle).toBe("Matt F | Personal Website");
    expect(pageDescriptionFor("/about")).toContain("About Matt F,");
    expect(JSON.stringify(siteIdentity)).not.toMatch(fullName);
  });

  it("keeps the full name out of the JSON-LD, FAQ answers included", () => {
    const jsonLd = JSON.stringify(
      siteJsonLd("https://example.test/og.png", "/", [
        { question: "Who am I?", text: "I'm Matt Fehrenbach, a full-stack developer." },
      ]),
    );

    expect(jsonLd).toContain("I'm Matt F, a full-stack developer.");
    expect(jsonLd).not.toMatch(fullName);
  });

  it("keeps the full name out of the discovery documents", () => {
    const documents = [
      JSON.stringify(buildArd()),
      buildLlmsTxt(),
      buildDevelopersLlmsTxt(),
      buildCvLlmsTxt(),
      buildApiLlmsTxt(),
      JSON.stringify(agentSkillSummaries()),
      ...agentSkillSummaries().map(({ name }) => agentSkillMarkdown(name) ?? ""),
    ];

    expect(documents.join("\n")).toContain("Matt F");
    expect(documents.join("\n")).not.toMatch(fullName);
  });

  it("keeps the full name out of the MCP server and its resources", () => {
    const texts = listResources().map(({ uri }) => readResource(uri)?.text ?? "");

    expect(serverInstructions).toContain("Matt F's site");
    expect(JSON.stringify(listResources())).not.toMatch(fullName);
    expect(texts.join("\n")).not.toMatch(fullName);
  });

  it("keeps LinkedIn out of the site identity, JSON-LD, discovery documents and MCP", () => {
    const texts = [
      JSON.stringify(siteIdentity),
      JSON.stringify(siteJsonLd("https://example.test/og.png", "/", [])),
      buildLlmsTxt(),
      buildDevelopersLlmsTxt(),
      buildApiLlmsTxt(),
      ...listResources().map(({ uri }) => readResource(uri)?.text ?? ""),
    ].join("\n");

    expect(siteIdentity.linkedin).toBeUndefined();
    expect(texts).toContain("github.com/ma-tf");
    expect(texts).not.toMatch(/linkedin/i);
  });

  it("titles the homepage Matt F", () => {
    expect(renderToStaticMarkup(<HomePage />)).toMatch(/<h1 class="sr-only">Matt F<\/h1>/);
  });

  it("leaves the CV out of the page inventory and navigation", () => {
    expect(cvPublished).toBe(false);
    expect(sitePages.map(({ path }) => path)).not.toContain("/cv");
    expect(siteNavLinks.map(({ href }) => href)).not.toContain("/cv");
    expect(staticPages.map(({ path }) => path)).not.toContain("/cv");
    expect(pageDescriptionFor("/cv")).toBeUndefined();
  });

  it("keeps the CV out of the header", () => {
    const html = renderToStaticMarkup(
      <Header
        currentPath="/"
        pages={siteNavLinks}
        email="hello@example.com"
        github="https://github.com/example"
        linkedin={siteIdentity.linkedin}
      />,
    );

    expect(html).not.toContain('aria-label="CV"');
    expect(html).not.toMatch(cvLink);
    expect(html).toContain("md:before:-left-48.5");
  });

  it("keeps the CV out of the discovery documents", () => {
    const documents = [
      JSON.stringify(resources),
      JSON.stringify(buildArd()),
      buildLlmsTxt(),
      buildDevelopersLlmsTxt(),
      buildApiLlmsTxt(),
      JSON.stringify(agentSkillSummaries()),
      ...agentSkillSummaries().map(({ name }) => agentSkillMarkdown(name) ?? ""),
    ].join("\n");

    expect(documents).not.toMatch(cvLink);
    expect(documents).not.toMatch(/\bCV\b/);
  });

  it("keeps the CV out of the MCP resources", () => {
    const listed = listResources();
    const texts = listed.map(({ uri }) => readResource(uri)?.text ?? "");

    expect(listed.length).toBeGreaterThan(0);
    expect(listed.map(({ uri }) => uri)).not.toContain("https://m4t.tf/cv");
    expect(listed.map(({ uri }) => uri)).not.toContain("https://m4t.tf/cv/llms.txt");
    expect(readResource("https://m4t.tf/cv")).toBeUndefined();
    expect(texts.join("\n")).not.toMatch(cvLink);
    expect(texts.join("\n")).toContain("[GitHub](https://github.com/ma-tf)[About](/about)");
  });

  it("serves the discovery guides and skills over MCP as the live documents read", () => {
    const guides = listResources().filter(({ uri }) => /llms\.txt$|SKILL\.md$/.test(uri));
    const guideTexts = guides.map(({ uri }) => readResource(uri)?.text ?? "");

    expect(guides.length).toBeGreaterThanOrEqual(5);
    expect(readResource("https://m4t.tf/llms.txt")?.text).toBe(buildLlmsTxt());
    expect(guideTexts.join("\n")).not.toMatch(/\bCV\b/);
    expect(JSON.stringify(guides)).not.toMatch(/\bCV\b/);
  });

  it("keeps the CV out of the Ask corpus", async () => {
    await ask("Where has Matt worked?", false, new AbortController().signal);

    expect(judged.urls.length).toBeGreaterThan(0);
    expect(judged.urls).not.toContain("https://m4t.tf/cv");
    expect(judged.urls).not.toContain("https://m4t.tf/llms.txt");
    expect(judged.contents.join("\n")).not.toMatch(cvLink);
    expect(
      judged.contents.find((content) => content.includes("the writing, the CV, and")),
    ).toBeDefined();
  });

  it("swaps the CV question in the Ask placeholder for one about the writing", () => {
    expect(askSamples).toHaveLength(4);
    expect(askSamples).toContain("What do you write about?");
    expect(askSamples.join("\n")).not.toMatch(/\bCV\b/);
  });

  it("drops CV links from served text while keeping the rest of each line", () => {
    const text = [
      "# Title",
      "",
      '[](/cv "CV")',
      "",
      "[CV](/cv)[GitHub](https://github.com/ma-tf)",
      "",
      "Read the [CV](/cv) page.",
      "",
      "*   [/cv/llms.txt](/cv/llms.txt) — text/plain — CV section guide",
      "*   [/llms.txt](/llms.txt) — text/plain — Agent site guide",
      "",
      '    curl -H "Accept: text/markdown" https://m4t.tf/cv',
      "Kept.",
    ].join("\n");

    expect(withoutCv(text)).toBe(
      [
        "# Title",
        "",
        "[GitHub](https://github.com/ma-tf)",
        "",
        "*   [/llms.txt](/llms.txt) — text/plain — Agent site guide",
        "",
        "Kept.",
      ].join("\n"),
    );
  });
});
