import { apiUrl, mcpPath, resources, siteUrl } from "@features/discovery/catalog";
import { askEnabled } from "@lib/feature-flags";
import { profile } from "@lib/profile";

const mcpServerEntry = {
  identifier: "urn:air:m4t.tf:server:mcp",
  displayName: "m4t.tf MCP server",
  type: "application/mcp-server-card+json",
  url: `${apiUrl}${mcpPath}`,
  description: "Ask questions answered from the content published on m4t.tf.",
  tags: ["ask", "site-content"],
  capabilities: ["ask"],
  representativeQueries: [
    "What has Matt written about <topic>?",
    `Who is ${profile.name}?`,
    "What has Matt worked on?",
  ],
};

export function buildArd() {
  return {
    specVersion: "1.0",
    host: {
      displayName: profile.name,
      identifier: "did:web:m4t.tf",
      documentationUrl: `${siteUrl}/developers`,
    },
    entries: [
      ...resources.map((resource) => ({
        identifier: resource.identifier,
        type: resource.type,
        url: `${siteUrl}${resource.path}`,
        displayName: resource.title,
        description: resource.description,
        tags: [...resource.tags],
        representativeQueries: [...resource.representativeQueries],
      })),
      ...(askEnabled ? [mcpServerEntry] : []),
    ],
  };
}
