import { resourceByPath, siteUrl } from "@features/discovery/catalog";

export function resourceMarkdownResponse(pathname: string): Response | undefined {
  const resource = resourceByPath(pathname);
  if (!resource) return undefined;

  const url = `${siteUrl}${resource.path}`;
  const markdown = [
    `# ${resource.title}`,
    "",
    resource.description,
    "",
    `The canonical resource is served at ${url} as \`${resource.type}\`.`,
    "This markdown representation summarises it with the details below.",
    "",
    "## Details",
    "",
    `- Canonical URL: ${url}`,
    `- Media type: ${resource.type}`,
    `- Tags: ${resource.tags.join(", ")}`,
    "",
    "## Representative queries",
    "",
    ...resource.representativeQueries.map((query) => `- ${query}`),
    "",
  ].join("\n");

  return new Response(markdown, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
}
