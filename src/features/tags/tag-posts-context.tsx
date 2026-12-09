import type { PlainPost } from "@features/blog/post-data";
import type { Tag } from "@features/tags/tag-data";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

export const TAG_POSTS_PAGE_SIZE = 10;

type TagPostsMonthGroup = {
  key: string;
  posts: PlainPost[];
};

type TagPostsValue = {
  tagName: string;
  groups: TagPostsMonthGroup[];
  currentPage: number;
  totalPages: number;
  paged: boolean;
  turn: -1 | 1;
  goToPage: (page: number) => void;
};

const TagPostsContext = createContext<TagPostsValue | null>(null);

export function TagPostsProvider({
  selected,
  postsByTag,
  allPosts,
  children,
}: {
  selected: Tag | null;
  postsByTag: Record<string, PlainPost[]>;
  allPosts: PlainPost[];
  children: ReactNode;
}) {
  const tagName = selected ? selected.tag : "blog";
  const posts = (selected && postsByTag[selected.tag]) ?? allPosts;
  const totalPages = Math.max(1, Math.ceil(posts.length / TAG_POSTS_PAGE_SIZE));
  const [page, setPage] = useState(0);
  const [paged, setPaged] = useState(false);
  const [turn, setTurn] = useState<-1 | 1>(1);

  const currentPage = page;
  const value = useMemo<TagPostsValue>(() => {
    const pagePosts = posts.slice(
      currentPage * TAG_POSTS_PAGE_SIZE,
      (currentPage + 1) * TAG_POSTS_PAGE_SIZE,
    );
    const goToPage = (next: number) => {
      setTurn(next < currentPage ? -1 : 1);
      setPage(Math.min(Math.max(next, 0), totalPages - 1));
      setPaged(true);
    };
    const months = new Map<string, PlainPost[]>();
    for (const post of pagePosts) {
      const key = post.publicationDate.slice(0, 7);
      if (!months.has(key)) months.set(key, []);
      months.get(key)!.push(post);
    }
    return {
      tagName,
      groups: [...months.entries()].map(([key, groupPosts]) => ({ key, posts: groupPosts })),
      currentPage,
      totalPages,
      paged,
      turn,
      goToPage,
    };
  }, [posts, currentPage, totalPages, paged, turn, tagName]);

  return <TagPostsContext.Provider value={value}>{children}</TagPostsContext.Provider>;
}

export function useTagPosts(): TagPostsValue {
  const context = useContext(TagPostsContext);
  if (!context) {
    throw new Error("useTagPosts must be used within TagPostsProvider");
  }

  return context;
}
