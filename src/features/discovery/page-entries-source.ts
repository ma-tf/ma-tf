import { getRawPosts } from "@features/blog/post-data";
import { buildPageEntries, type PageEntry } from "@features/discovery/page-entries";
import { getTagIndex } from "@features/tags/tag-data";
import { getCollection, type CollectionEntry } from "astro:content";

export async function getPageEntries(): Promise<readonly PageEntry[]> {
  const [posts, tagIndex, vignettes] = await Promise.all([
    getRawPosts(),
    getTagIndex(),
    getCollection("vignettes"),
  ]);

  return buildPageEntries({
    posts: posts.map((post) => ({
      slug: post.data.slug,
      title: post.data.title,
      description: post.data.description,
      publicationDate: post.data.publicationDate,
    })),
    tags: tagIndex.tags,
    vignettes: vignettes
      .filter((entry: CollectionEntry<"vignettes">) => entry.data.enabled)
      .map((entry) => ({
        slug: entry.data.slug,
        title: entry.data.id,
        description: entry.data.summary,
      })),
  });
}
