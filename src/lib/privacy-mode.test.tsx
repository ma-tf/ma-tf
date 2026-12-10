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
import { HomePage } from "@features/home/home";
import { serverInstructions } from "@features/mcp/identity";
import { listResources, readResource } from "@features/mcp/read";
import { pageDescriptionFor, siteIdentity, siteJsonLd } from "@features/seo/site-metadata";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("@lib/feature-flags", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@lib/feature-flags")>()),
  askEnabled: true,
  privacyMode: true,
}));

const fullName = /fehrenbach/i;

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

  it("titles the homepage Matt F", () => {
    expect(renderToStaticMarkup(<HomePage />)).toMatch(/<h1 class="sr-only">Matt F<\/h1>/);
  });
});
