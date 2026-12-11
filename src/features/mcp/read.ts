import type { ResourceArtefact } from "@features/ask/corpus/types";
import type { McpResource } from "@features/mcp/catalogue";

import { siteUrl } from "@features/discovery/catalog";
import {
  agentSkillMarkdown,
  agentSkillSummaries,
  skillUrl,
} from "@features/discovery/documents/agent-skills";
import {
  buildCvLlmsTxt,
  buildDevelopersLlmsTxt,
  buildLlmsTxt,
} from "@features/discovery/documents/llms";
import generated from "@features/mcp/resources.generated.json";
import { cvGuidePath, withoutCvEntries } from "@lib/cv";
import { withOwnerNameIn } from "@lib/owner";

type McpResourceText = {
  uri: string;
  mimeType: "text/markdown";
  text: string;
};

type LiveResource = { text: () => string; description?: string };

const liveResources = new Map<string, LiveResource>([
  [`${siteUrl}/llms.txt`, { text: buildLlmsTxt }],
  [`${siteUrl}/developers/llms.txt`, { text: buildDevelopersLlmsTxt }],
  [`${siteUrl}${cvGuidePath}`, { text: buildCvLlmsTxt }],
  ...agentSkillSummaries().map(({ name, description }): [string, LiveResource] => [
    `${siteUrl}${skillUrl(name)}`,
    { text: () => agentSkillMarkdown(name) ?? "", description },
  ]),
]);

function withLiveText<T extends { uri: string; text: string; description: string }>(
  resource: T,
): T {
  const live = liveResources.get(resource.uri);

  return live
    ? { ...resource, text: live.text(), description: live.description ?? resource.description }
    : resource;
}

const servedResources = withoutCvEntries(
  withOwnerNameIn(generated as ResourceArtefact).resources,
  "uri",
  "text",
).map(withLiveText);

export function listResources(): McpResource[] {
  return servedResources.map((resource) => ({
    uri: resource.uri,
    name: resource.name,
    title: resource.title,
    description: resource.description,
    mimeType: resource.mimeType,
    ...(resource.annotations ? { annotations: resource.annotations } : {}),
  }));
}

export function readResource(uri: string): McpResourceText | undefined {
  const resource = servedResources.find((candidate) => candidate.uri === uri);

  if (!resource) return undefined;

  return { uri, mimeType: "text/markdown", text: resource.text };
}
