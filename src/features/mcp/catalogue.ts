import { resourceByPath, siteUrl } from "@features/discovery/catalog";
import { agentSkillSummaries, skillUrl } from "@features/discovery/documents/agent-skills";
import { routableEntries, type PageEntry } from "@features/discovery/page-entries";
import { getPageEntries } from "@features/discovery/page-entries-source";
import { cvGuidePath } from "@lib/cv";

export type McpResource = {
  uri: string;
  name: string;
  title: string;
  description: string;
  mimeType: "text/markdown";
  annotations?: { lastModified: string };
};

const guidePaths = ["/llms.txt", "/blog/llms.txt", "/developers/llms.txt", cvGuidePath];

function pageResource(entry: PageEntry): McpResource {
  return {
    uri: `${siteUrl}${entry.path}`,
    name: entry.path === "/" ? "home" : entry.path.slice(1),
    title: entry.title,
    description: entry.description,
    mimeType: "text/markdown",
    ...(entry.lastmod ? { annotations: { lastModified: entry.lastmod } } : {}),
  };
}

function guideResources(path: string): McpResource[] {
  const resource = resourceByPath(path);

  if (!resource) return [];

  return [
    {
      uri: `${siteUrl}${path}`,
      name: path.slice(1),
      title: resource.title,
      description: resource.description,
      mimeType: "text/markdown",
    },
  ];
}

function skillResource(skill: { name: string; description: string }): McpResource {
  return {
    uri: `${siteUrl}${skillUrl(skill.name)}`,
    name: `agent-skills/${skill.name}`,
    title: skill.name,
    description: skill.description,
    mimeType: "text/markdown",
  };
}

type McpResourceGroups = { pages: McpResource[]; guides: McpResource[]; skills: McpResource[] };

export async function listResourceGroups(): Promise<McpResourceGroups> {
  const inventory = await getPageEntries();

  return {
    pages: routableEntries(inventory).map(pageResource),
    guides: guidePaths.flatMap(guideResources),
    skills: agentSkillSummaries().map(skillResource),
  };
}

export async function listResourceMetadata(): Promise<McpResource[]> {
  const { pages, guides, skills } = await listResourceGroups();

  return [...pages, ...guides, ...skills];
}
