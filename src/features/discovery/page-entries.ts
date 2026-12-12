import { representationsOf } from "@features/discovery/catalog";
import { sitePages } from "@lib/page-inventory";

type PageKind = "page" | "post" | "tag" | "vignette";

export type PageEntry = {
  path: string;
  title: string;
  description: string;
  kind: PageKind;
  lastmod?: string;
};

export const staticPages: readonly PageEntry[] = sitePages
  .filter(({ discoverable, path }) => discoverable && representationsOf(path).kind === "page")
  .map(({ path, label, description }) => ({ path, title: label, description, kind: "page" }));

export const routableKinds = ["page", "post", "vignette"] as const satisfies readonly PageKind[];

type PageEntriesInput = {
  posts: { slug: string; title: string; description: string; publicationDate: Date }[];
  tags: { tag: string }[];
  vignettes: { slug: string; title: string; description: string }[];
};

export function buildPageEntries(input: PageEntriesInput): readonly PageEntry[] {
  return [
    ...staticPages,
    ...input.posts.map((post): PageEntry => ({
      path: `/posts/${encodeURIComponent(post.slug)}`,
      title: post.title,
      description: post.description,
      kind: "post",
      lastmod: post.publicationDate.toISOString(),
    })),
    ...input.tags.map(({ tag }): PageEntry => ({
      path: `/blog/${encodeURIComponent(tag)}`,
      title: tag,
      description: `Posts tagged ${tag}.`,
      kind: "tag",
    })),
    ...input.vignettes.map((vignette): PageEntry => ({
      path: `/vignettes/${encodeURIComponent(vignette.slug)}`,
      title: vignette.title,
      description: vignette.description,
      kind: "vignette",
    })),
  ];
}

export function routableEntries(inventory: readonly PageEntry[]): readonly PageEntry[] {
  return inventory.filter((entry) => (routableKinds as readonly PageKind[]).includes(entry.kind));
}
