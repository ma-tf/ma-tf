import { linkHeader, resources } from "@features/discovery/catalog";
import { agentSkillMarkdown } from "@features/discovery/documents/agent-skills";
import { buildArd } from "@features/discovery/documents/ard";
import {
  buildApiLlmsTxt,
  buildDevelopersLlmsTxt,
  buildLlmsTxt,
} from "@features/discovery/documents/llms";
import { buildOpenApiDocument } from "@features/discovery/documents/openapi";
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("@lib/feature-flags", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@lib/feature-flags")>()),
  apiOrigin: null,
  sameOriginApi: false,
  askEnabled: false,
}));

const apiCatalog = "/.well-known/api-catalog";

describe("static target", () => {
  it("drops the API catalogue from the resources and the Link header", () => {
    expect(resources.some(({ path }) => path === apiCatalog)).toBe(false);
    expect(linkHeader).not.toContain("api-catalog");
  });

  it("keeps the API catalogue out of the discovery documents", () => {
    const documents = [
      JSON.stringify(buildArd()),
      JSON.stringify(buildOpenApiDocument()),
      buildLlmsTxt(),
      buildDevelopersLlmsTxt(),
      buildApiLlmsTxt(),
      agentSkillMarkdown("discover-site-resources") ?? "",
    ];

    for (const document of documents) expect(document).not.toContain(apiCatalog);
  });
});
