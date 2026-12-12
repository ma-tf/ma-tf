import { buildMcpServerCard } from "@features/discovery/documents/mcp-server-card";
import { describe, expect, it } from "vite-plus/test";

const card = buildMcpServerCard();

describe("buildMcpServerCard", () => {
  it("keeps the description within the schema limit", () => {
    expect(card.description.length).toBeLessThanOrEqual(100);
  });

  it("advertises the MCP endpoint in both URL fields and remotes", () => {
    expect(card.url).toBe("https://m4t.tf/mcp");
    expect(card.serverUrl).toBe("https://m4t.tf/mcp");
    expect(card.remotes).toEqual([{ type: "streamable-http", url: "https://m4t.tf/mcp" }]);
    expect(card.transport).toBe("streamable-http");
    expect(card.protocolVersion).toBe("2026-07-28");
  });

  it("omits tools so agents trust the live tools/list", () => {
    expect(card).not.toHaveProperty("tools");
  });
});
