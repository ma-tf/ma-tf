import { cvPath, withoutCvPaths } from "@lib/cv";
import { askEnabled } from "@lib/feature-flags";
import { ownerName } from "@lib/owner";

type SectionWash = "emerald" | "plum" | "ember" | "blue" | "cyan" | "taupe";

export type PageAccent = SectionWash;

type PageLink = { label: string; href: string };

type SitePage = { path: string; label: string; description: string; discoverable: boolean } & (
  | { kind: "homepage" }
  | { kind: "section"; wash: SectionWash; subpagePrefix?: string }
  | { kind: "supplementary"; slot: number; parent?: SitePage }
);

type Section = Extract<SitePage, { kind: "section" }>;

export type Place =
  | { kind: "homepage" }
  | { kind: "section"; turn: number; depth: 0 | 1 }
  | { kind: "row"; slot: number };

const SECTIONS = [
  {
    path: "/blog",
    label: "Blog",
    description: "writing about software development, programming, and tools",
    discoverable: true,
    kind: "section",
    wash: "emerald",
    subpagePrefix: "/posts",
  },
  {
    path: "/projects",
    label: "Projects",
    description: "software projects",
    discoverable: false,
    kind: "section",
    wash: "plum",
  },
  {
    path: "/photography",
    label: "Photography",
    description: "photography collections",
    discoverable: true,
    kind: "section",
    wash: "ember",
  },
  {
    path: "/vignettes",
    label: "Vignettes",
    description: "short-form creative projects",
    discoverable: true,
    kind: "section",
    wash: "blue",
  },
  {
    path: "/graphics",
    label: "Graphics",
    description: "graphics and creative coding work",
    discoverable: true,
    kind: "section",
    wash: "cyan",
  },
  {
    path: "/music",
    label: "Music",
    description: "music-related projects and media",
    discoverable: true,
    kind: "section",
    wash: "taupe",
  },
] as const satisfies readonly Section[];

type Each<Items extends readonly unknown[], T> = { readonly [K in keyof Items]: T };

export type PerSection<T> = Each<typeof SECTIONS, T>;

export const sections: readonly Section[] = SECTIONS;

export const mcpServerPagePath = "/developers/mcp";

const developersPage: SitePage = {
  path: "/developers",
  label: "Developers",
  description: "machine-readable endpoints, retrieval quickstart, and error shape",
  discoverable: true,
  kind: "supplementary",
  slot: 4,
};

const allPages: readonly SitePage[] = [
  {
    path: "/",
    label: "Home",
    description: `overview of ${ownerName} and the site`,
    discoverable: true,
    kind: "homepage",
  },
  {
    path: "/about",
    label: "About",
    description: "background and purpose of the site",
    discoverable: true,
    kind: "supplementary",
    slot: 1,
  },
  {
    path: cvPath,
    label: "CV",
    description: "experience, technical strengths, education, and projects",
    discoverable: true,
    kind: "supplementary",
    slot: -1,
  },
  ...sections,
  {
    path: "/contact",
    label: "Contact",
    description: "current contact guidance",
    discoverable: true,
    kind: "supplementary",
    slot: 2,
  },
  developersPage,
  ...(askEnabled
    ? [
        {
          path: mcpServerPagePath,
          label: "MCP server",
          description: "the MCP server: endpoint, tools, resources, rate limit, and client setup",
          discoverable: true,
          kind: "supplementary",
          slot: 5,
          parent: developersPage,
        } as const,
      ]
    : []),
  {
    path: "/privacy",
    label: "Privacy",
    description: "initial privacy notice",
    discoverable: true,
    kind: "supplementary",
    slot: 3,
  },
];

export const sitePages: readonly SitePage[] = withoutCvPaths(allPages, ({ path }) => path);

export function parentOf(page: SitePage): SitePage | undefined {
  return page.kind === "supplementary" ? page.parent : undefined;
}

const linkTo = ({ label, path }: SitePage): PageLink => ({ label, href: path });

export const siteNavLinks: PageLink[] = sitePages
  .filter((page) => page.discoverable && !parentOf(page))
  .map(linkTo);

export const exploreLinks: PageLink[] = sections
  .filter(({ discoverable }) => discoverable)
  .map(linkTo);

const HOMEPAGE: Place = { kind: "homepage" };

const sectionIndexOf = (path: string) =>
  sections.findIndex((section) => path === section.path || path.startsWith(`${section.path}/`));

function sectionOf(path: string): { section: Section; turn: number; depth: 0 | 1 } | undefined {
  const subpage = sections.findIndex(
    ({ subpagePrefix }) => subpagePrefix !== undefined && path.startsWith(`${subpagePrefix}/`),
  );
  const index = subpage >= 0 ? subpage : sectionIndexOf(path);
  const section = sections[index];
  if (!section) return undefined;
  return { section, turn: index / sections.length, depth: subpage >= 0 ? 1 : 0 };
}

export function pageOf(path: string): SitePage | undefined {
  return sitePages.find((candidate) => candidate.path === path) ?? sectionOf(path)?.section;
}

export function placeOf(path: string): Place | undefined {
  const page = sitePages.find((candidate) => candidate.path === path);
  if (page?.kind === "homepage") return HOMEPAGE;
  if (page?.kind === "supplementary") return { kind: "row", slot: page.slot };
  const found = sectionOf(path);
  return found && { kind: "section", turn: found.turn, depth: found.depth };
}

export function pageAccent(path: string): PageAccent | undefined {
  return sectionOf(path)?.section.wash;
}

export function sectionLinks(path: string): PageLink[] {
  const own = sectionIndexOf(path);
  return [
    ...sitePages.filter(({ kind }) => kind === "homepage"),
    ...sections.filter((_, index) => index !== own),
  ].map(linkTo);
}
