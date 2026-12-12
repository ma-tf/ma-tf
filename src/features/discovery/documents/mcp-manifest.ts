import { apiUrl, mcpPath, mcpServerCardPath, siteUrl } from "@features/discovery/catalog";

export function buildMcpManifest() {
  return {
    mcp_version: "2026-07-28",
    endpoints: [
      {
        url: `${apiUrl}${mcpPath}`,
        transport: "streamable-http",
        capabilities: ["tools", "resources"],
      },
    ],
    serverCard: `${siteUrl}${mcpServerCardPath}`,
  };
}
