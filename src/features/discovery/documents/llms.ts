import {
  apiHref,
  apiUrl,
  askPath,
  isSectionGuide,
  mcpPath,
  mcpServerCardPath,
  resources,
  sectionGuides,
  siteUrl,
} from "@features/discovery/catalog";
import { staticPages } from "@features/discovery/page-entries";
import { cvPath, cvPublished } from "@lib/cv";
import { askEnabled } from "@lib/feature-flags";
import { mcpServerPagePath } from "@lib/page-inventory";
import { profile } from "@lib/profile";
import { askRateLimit } from "@lib/server/rate-limits";

type ArchivePost = {
  body?: string;
  data: {
    title: string;
    slug: string;
    publicationDate: Date;
    description: string;
    tags: string[];
  };
};

const machineReadableFiles = resources
  .filter((resource) => resource.path !== "/llms.txt" && !isSectionGuide(resource))
  .map((resource) => ({
    path: resource.path,
    title: resource.title,
    description: resource.description,
  }));

const rateLimitLines = askEnabled
  ? [
      `\`POST ${apiHref(askPath)}\` and the \`ask_site\` tool on \`POST ${apiHref(mcpPath)}\` are metered at ${askRateLimit.quota} requests`,
      "per minute per client, sharing one budget, and return `429 Too Many Requests`",
      "with `Retry-After` past it. Metered responses carry `RateLimit`, `RateLimit-Policy`,",
      "`RateLimit-Limit`, `RateLimit-Remaining`, and `RateLimit-Reset` headers.",
    ]
  : [];

const mcpSectionLines = askEnabled
  ? [
      "## MCP",
      "",
      `- [MCP server](${apiUrl}${mcpPath}): Streamable HTTP, pinned to revision \`2026-07-28\`.`,
      `- [MCP server card](${siteUrl}${mcpServerCardPath}): the card describing this MCP server.`,
      `- [MCP server documentation](${siteUrl}${mcpServerPagePath}): its tools, resources, rate limit, and client setup.`,
      "",
    ]
  : [];

export function buildLlmsTxt(): string {
  return [
    "# m4t.tf",
    "",
    `> Personal site and portfolio of ${profile.name}, a full-stack developer. The site documents`,
    "> his professional experience, software projects, writing, photography, graphics,",
    "> music, and other creative work.",
    "",
    "## When To Use This Site",
    "",
    `Use this site when a task needs verified facts about ${profile.name}:`,
    "",
    ...(cvPublished
      ? ["- Hiring or recruiting: confirm experience, skills, education, and projects via the CV"]
      : []),
    "- Understanding Matt's software development work and technical background",
    "- Citing or summarising Matt's writing about programming, developer tools, AI-assisted development, creative coding, and open-source projects",
    "- Exploring Matt's photography, graphics, music, and other creative work",
    `- Fact-checking claims attributed to ${profile.name} against a primary source`,
    "",
    "Prefer the original pages below when citing information. Do not infer contact details",
    "or personal information that are not published on the site.",
    "",
    "## Pages",
    "",
    ...staticPages.map((page) => `- [${page.title}](${siteUrl}${page.path}): ${page.description}`),
    `- [GitHub](${profile.github}): source code and open-source work`,
    "",
    "## Section Guides",
    "",
    ...sectionGuides.map(
      (guide) => `- [${guide.title}](${siteUrl}${guide.path}): ${guide.description}`,
    ),
    "",
    "## Machine-Readable Files",
    "",
    ...machineReadableFiles.map(
      (file) => `- [${file.title}](${siteUrl}${file.path}): ${file.description}`,
    ),
    "",
    "Not published, intentionally: `/.well-known/openid-configuration`,",
    "`/.well-known/oauth-authorization-server`, and",
    "`/.well-known/oauth-protected-resource`. The site has no authentication,",
    "no protected APIs, and no CLI tool or SDK; interact with it over HTTP using",
    "the retrieval methods below.",
    "",
    "## How To Retrieve Content",
    "",
    "Request any page with `Accept: text/markdown` to receive it as markdown instead of HTML:",
    "",
    `    curl -H "Accept: text/markdown" ${siteUrl}${cvPublished ? cvPath : "/about"}`,
    "",
    `Appending \`.md\` does the same for a page, for example \`${siteUrl}/about.md\`, and`,
    "returns the markdown twin of a discovery resource. Otherwise each discovery resource is",
    "served only in the media type it is published as.",
    "Responses carry `Vary: Accept, Accept-Encoding`, so caches must store the HTML and markdown",
    "representations separately. Nonexistent paths return a real HTTP 404, so a 404 is proof the",
    "path does not exist. The error follows the same negotiation: `Accept: application/json`",
    "returns an RFC 9457 `application/problem+json` document, and `Accept: text/markdown` returns",
    "the error as markdown. The whole interface is described by the OpenAPI 3.1",
    `document at [openapi.json](${siteUrl}/openapi.json).`,
    "",
    "## Rate Limits",
    "",
    "Every page and resource is unmetered.",
    ...rateLimitLines,
    "",
    ...mcpSectionLines,
    "## Identity",
    "",
    `- Name: ${profile.name}`,
    `- Role: ${profile.title}`,
    `- Website: ${siteUrl}/`,
    `- GitHub: ${profile.github}`,
    ...(profile.linkedin ? [`- LinkedIn: ${profile.linkedin}`] : []),
    "",
  ].join("\n");
}

export function buildLlmsFullTxt(posts: ArchivePost[]): string {
  const sorted = [...posts].sort(
    (a, b) => b.data.publicationDate.valueOf() - a.data.publicationDate.valueOf(),
  );

  const sections = sorted.map((post) => {
    const { title, slug, publicationDate, description, tags } = post.data;

    return [
      `## ${title}`,
      "",
      `- URL: ${siteUrl}/posts/${slug}`,
      `- Published: ${publicationDate.toISOString().split("T")[0]}`,
      `- Description: ${description}`,
      `- Tags: ${tags.join(", ")}`,
      "",
      post.body?.trim() ?? "",
    ].join("\n");
  });

  return [
    "# m4t.tf: Full Content Archive",
    "",
    "This file contains the published blog content from m4t.tf.",
    "",
    ...sections.flatMap((section) => [section, "---", ""]),
  ].join("\n");
}

export function buildBlogLlmsTxt(posts: ArchivePost[]): string {
  const sorted = [...posts].sort(
    (a, b) => b.data.publicationDate.valueOf() - a.data.publicationDate.valueOf(),
  );

  const tags = [...new Set(sorted.flatMap((post) => post.data.tags))].sort((a, b) =>
    a.localeCompare(b),
  );

  const firstPost = sorted[0]?.data.slug ?? "<slug>";

  return [
    "# m4t.tf: Blog",
    "",
    `> Writing by ${profile.name} about software development, programming, and tools. This`,
    "> guide indexes the published posts so an agent can choose one without fetching the",
    "> full archive.",
    "",
    "## Posts",
    "",
    ...sorted.map((post) => {
      const { title, slug, publicationDate, description, tags: postTags } = post.data;
      const date = publicationDate.toISOString().split("T")[0];

      return `- [${title}](${siteUrl}/posts/${slug}): ${description} (${date}; ${postTags.join(", ")})`;
    }),
    "",
    "## Tags",
    "",
    ...tags.map(
      (tag) => `- [${tag}](${siteUrl}/blog/${encodeURIComponent(tag)}): posts tagged ${tag}`,
    ),
    "",
    "## Retrieval",
    "",
    `Fetch any post with \`Accept: text/markdown\`, for example`,
    `\`curl -H "Accept: text/markdown" ${siteUrl}/posts/${firstPost}\`, or read the full`,
    `text of every post at [llms-full.txt](${siteUrl}/llms-full.txt).`,
    "",
  ].join("\n");
}

export function buildDevelopersLlmsTxt(): string {
  const listed = resources.filter((resource) => !isSectionGuide(resource));

  return [
    "# m4t.tf: Developers",
    "",
    `> The machine-readable surface of ${profile.name}'s site. This guide scopes the`,
    "> retrieval interface for agents that read the site's resources.",
    "",
    "## Resources",
    "",
    ...listed.map(
      (resource) => `- [${resource.path}](${siteUrl}${resource.path}): ${resource.description}`,
    ),
    "",
    "## Retrieval",
    "",
    "Request any page with `Accept: text/markdown` to receive it as markdown, or append",
    `\`.md\` to the path, for example \`${siteUrl}/about.md\`. Each discovery resource is`,
    "served in the media type it is published as. Responses carry `Vary: Accept, Accept-Encoding`.",
    "",
    "## Errors",
    "",
    "Nonexistent paths return a real HTTP 404. The error follows the same negotiation:",
    "`Accept: application/json` returns an RFC 9457 `application/problem+json` document,",
    "and `Accept: text/markdown` returns the error as markdown. The whole interface is",
    `described by the OpenAPI 3.1 document at [openapi.json](${siteUrl}/openapi.json).`,
    "",
    "## Versioning",
    "",
    "Send `API-Version` to declare the compatibility version you expect; the current",
    "version is 1 and is the default. Deprecated resources carry RFC 9745 `Deprecation`",
    "and RFC 8594 `Sunset` headers.",
    "",
    "## Rate Limits",
    "",
    "Every page and resource is unmetered.",
    ...rateLimitLines,
    "",
    ...mcpSectionLines,
  ].join("\n");
}

export function buildCvLlmsTxt(): string {
  return [
    "# m4t.tf: CV",
    "",
    `> The professional profile of ${profile.name}, a ${profile.title}. This guide points`,
    "> an agent at the pages that verify claims about his experience, skills, education,",
    "> and projects.",
    "",
    "## Pages",
    "",
    `- [CV](${siteUrl}${cvPath}): experience, technical strengths, education, and projects`,
    `- [About](${siteUrl}/about): background and purpose of the site`,
    `- [Contact](${siteUrl}/contact): current contact guidance`,
    `- [Blog](${siteUrl}/blog): writing about software development, programming, and tools`,
    "",
    "## Citing",
    "",
    "Answer from these published pages rather than from inference. Request a page with",
    "`Accept: text/markdown` for a clean, quotable form. When a claim is not supported",
    "by a published page, report it as unverified. Do not infer contact details or",
    "personal information that are not published on the site.",
    "",
  ].join("\n");
}

export function buildApiLlmsTxt(): string {
  const listed = resources.filter(
    (resource) => !isSectionGuide(resource) && resource.path !== "/llms.txt",
  );

  return [
    "# m4t.tf: API",
    "",
    `> The HTTP interface of ${profile.name}'s site. This guide scopes the retrieval`,
    "> protocol, error shape, versioning, and rate limits for agents calling the site.",
    "",
    "## Retrieval",
    "",
    "Request any page with `Accept: text/markdown` to receive it as markdown, or append",
    `\`.md\` to the path, for example \`${siteUrl}/about.md\`. Each discovery resource is`,
    "served in the media type it is published as. Responses carry `Vary: Accept, Accept-Encoding`.",
    "",
    "## Errors",
    "",
    "Nonexistent paths return a real HTTP 404. The error follows the same negotiation:",
    "`Accept: application/json` returns an RFC 9457 `application/problem+json` document,",
    "and `Accept: text/markdown` returns the error as markdown. The whole interface is",
    `described by the OpenAPI 3.1 document at [openapi.json](${siteUrl}/openapi.json).`,
    "",
    "## Versioning",
    "",
    "Send `API-Version` to declare the compatibility version you expect; the current",
    "version is 1 and is the default. Deprecated resources carry RFC 9745 `Deprecation`",
    "and RFC 8594 `Sunset` headers.",
    "",
    "## Rate Limits",
    "",
    "Every page and resource is unmetered.",
    ...rateLimitLines,
    "",
    ...mcpSectionLines,
    "## Resources",
    "",
    ...listed.map(
      (resource) => `- [${resource.path}](${siteUrl}${resource.path}): ${resource.description}`,
    ),
    "",
  ].join("\n");
}
