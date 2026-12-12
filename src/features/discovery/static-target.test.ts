import { linkHeader, resources } from "@features/discovery/catalog";
import { agentSkillMarkdown } from "@features/discovery/documents/agent-skills";
import { buildArd } from "@features/discovery/documents/ard";
import {
  buildApiLlmsTxt,
  buildDevelopersLlmsTxt,
  buildLlmsTxt,
} from "@features/discovery/documents/llms";
import { buildMcpRegistryServer } from "@features/discovery/documents/mcp-registry";
import { buildMcpServerCard } from "@features/discovery/documents/mcp-server-card";
import { buildOpenApiDocument } from "@features/discovery/documents/openapi";
import { validate } from "@readme/openapi-parser";
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("@lib/feature-flags", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@lib/feature-flags")>()),
  apiOrigin: "https://m4t.tf",
  sameOriginApi: false,
  askEnabled: true,
}));

const apiCatalog = "/.well-known/api-catalog";

const mcpUrl = "https://m4t.tf/mcp";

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

  it("advertises the MCP endpoint at the API origin", () => {
    expect(linkHeader).toContain(`<${mcpUrl}>; rel="mcp"`);
    expect(buildArd().entries.some(({ url }) => url === mcpUrl)).toBe(true);
    expect(buildMcpServerCard()).toMatchObject({ url: mcpUrl, serverUrl: mcpUrl });
    expect(buildMcpServerCard().remotes).toEqual([{ type: "streamable-http", url: mcpUrl }]);
    expect(buildMcpRegistryServer().remotes).toEqual([{ type: "streamable-http", url: mcpUrl }]);
    expect(buildLlmsTxt()).toContain(`(${mcpUrl})`);
    expect(agentSkillMarkdown("discover-site-resources")).toContain(`at ${mcpUrl},`);
  });

  it("names the metered endpoints by absolute URL", () => {
    const metered = "POST https://m4t.tf/ask` and the `ask_site` tool on `POST https://m4t.tf/mcp`";

    expect(buildLlmsTxt()).toContain(metered);
    expect(agentSkillMarkdown("discover-site-resources")).toContain(metered);
    expect(buildOpenApiDocument().info.description).toContain(
      "POST https://m4t.tf/ask and the ask_site tool on POST https://m4t.tf/mcp",
    );
  });

  it("serves the OpenAPI API operations from the API origin", async () => {
    const { paths } = buildOpenApiDocument() as { paths: Record<string, { servers?: unknown }> };

    expect(paths["/ask"]?.servers).toEqual([{ url: "https://m4t.tf" }]);
    expect(paths["/mcp"]?.servers).toEqual([{ url: "https://m4t.tf" }]);
    expect(paths["/llms.txt"]?.servers).toBeUndefined();
    await expect(validate(structuredClone(buildOpenApiDocument()) as never)).resolves.toBeTruthy();
  });
});
