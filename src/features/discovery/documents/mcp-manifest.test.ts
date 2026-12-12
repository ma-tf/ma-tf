import { buildMcpManifest } from "@features/discovery/documents/mcp-manifest";
import { describe, expect, it } from "vite-plus/test";

const manifest = buildMcpManifest();

describe("buildMcpManifest", () => {
  it("pins the revision, endpoint, capabilities and server card", () => {
    expect(manifest.mcp_version).toBe("2026-07-28");
    expect(manifest.endpoints).toEqual([
      {
        url: "https://m4t.tf/mcp",
        transport: "streamable-http",
        capabilities: ["tools", "resources"],
      },
    ]);
    expect(manifest.serverCard).toBe("https://m4t.tf/.well-known/mcp/server-card.json");
  });
});
