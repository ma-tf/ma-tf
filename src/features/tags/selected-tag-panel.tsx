import type { PlainPost } from "@features/blog/post-data";
import type { Tag } from "@features/tags/tag-data";
import type { ComponentProps } from "react";

import { NavButton } from "@components/nav-button";
import { TitleStop } from "@components/title-stop";
import { TagPostsProvider, useTagPosts } from "@features/tags/tag-posts-context";
import { ArrowLeftIcon, ArrowRightIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { useEffect, useRef } from "react";

function TagPostsPagination() {
  const { currentPage, totalPages, goToPage } = useTagPosts();
  return (
    <nav aria-label="Tag posts pages" className="flex w-fit items-center gap-3 md:gap-2">
      <button
        type="button"
        aria-label="Previous page"
        disabled={currentPage === 0}
        onClick={() => goToPage(currentPage - 1)}
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xs text-foreground transition-colors duration-150 hover:text-foreground/70 disabled:cursor-not-allowed disabled:opacity-40 md:size-3.5"
      >
        <ArrowLeftIcon className="size-4 md:size-3.5" aria-hidden="true" />
      </button>
      <span className="text-xs text-muted-foreground">
        {currentPage + 1}/{totalPages}
      </span>
      <button
        type="button"
        aria-label="Next page"
        disabled={currentPage === totalPages - 1}
        onClick={() => goToPage(currentPage + 1)}
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xs text-foreground transition-colors duration-150 hover:text-foreground/70 disabled:cursor-not-allowed disabled:opacity-40 md:size-3.5"
      >
        <ArrowRightIcon className="size-4 md:size-3.5" aria-hidden="true" />
      </button>
    </nav>
  );
}

function TagPostsTitle({ children, className, ...props }: ComponentProps<"h1">) {
  return (
    <h1 className={cn("text-3xl font-bold", className)} {...props}>
      {children}
    </h1>
  );
}

function TagPostsList({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex min-h-0 min-w-0 flex-col gap-4 md:overflow-y-auto", className)}
      {...props}
    >
      {children}
    </div>
  );
}

function TagPostsMonth({ children, className, ...props }: ComponentProps<"section">) {
  return (
    <section className={cn("flex min-w-0 flex-col gap-2", className)} {...props}>
      {children}
    </section>
  );
}

function TagPostsMonthLabel({ children, className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn("text-xs font-medium text-foreground/70 md:text-muted-foreground", className)}
      {...props}
    >
      {children}
    </span>
  );
}

function TagPostsMonthPosts({ children, className, ...props }: ComponentProps<"ul">) {
  return (
    <ul className={cn("flex min-w-0 flex-col gap-2", className)} {...props}>
      {children}
    </ul>
  );
}

function TagPostRow({ children, className, ...props }: ComponentProps<"li">) {
  return (
    <li data-sfx="hover" className={cn("group relative min-w-0", className)} {...props}>
      {children}
      <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-4 bg-linear-to-l from-background to-transparent md:block" />
    </li>
  );
}

function TagPostLink({ children, className, ...props }: ComponentProps<"a">) {
  return (
    <a
      className={cn(
        "flex min-h-11 items-center text-sm font-semibold md:block md:min-h-0 md:truncate md:text-xs",
        className,
      )}
      {...props}
    >
      <span className="inline-block transition-[color,transform] duration-150 group-hover:translate-x-4 group-hover:text-page-accent">
        {children}
      </span>
    </a>
  );
}

function TagPosts() {
  const { tagName, groups, currentPage, totalPages } = useTagPosts();
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [currentPage]);

  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-4 md:pl-4">
      <TagPostsTitle>
        {tagName}
        <TitleStop />
      </TagPostsTitle>
      <TagPostsList ref={listRef}>
        {groups.map(({ key, posts }) => (
          <TagPostsMonth key={key}>
            <TagPostsMonthLabel>{`:: ${key}`}</TagPostsMonthLabel>
            <TagPostsMonthPosts>
              {posts.map((post) => (
                <TagPostRow key={post.slug}>
                  <TagPostLink href={`/posts/${post.slug}`}>{post.title}</TagPostLink>
                </TagPostRow>
              ))}
            </TagPostsMonthPosts>
          </TagPostsMonth>
        ))}
      </TagPostsList>
      {totalPages > 1 && <TagPostsPagination />}
    </div>
  );
}

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/photography", label: "Photography" },
  { href: "/vignettes", label: "Vignettes" },
  { href: "/music", label: "Music" },
];

function PanelNav() {
  return (
    <nav className="hidden items-center justify-end md:flex">
      <div className="flex flex-col gap-1">
        {NAV_LINKS.map(({ href, label }) => (
          <NavButton key={href} href={href}>
            {label}
          </NavButton>
        ))}
      </div>
    </nav>
  );
}

export function SelectedTagPanel({
  selected,
  postsByTag,
  allPosts,
}: {
  selected: Tag | null;
  postsByTag: Record<string, PlainPost[]>;
  allPosts: PlainPost[];
}) {
  return (
    <div
      data-parallax={60}
      className="relative z-20 flex w-full flex-col gap-3 border-t px-4 pt-10 pb-8 md:absolute md:top-0 md:right-5.5 md:z-10 md:grid md:h-dvh md:w-sm md:grid-rows-[2fr_3fr] md:gap-0 md:border-t-0 md:px-8 md:py-12"
    >
      <PanelNav />
      <TagPostsProvider
        key={selected?.tag ?? "blog"}
        selected={selected}
        postsByTag={postsByTag}
        allPosts={allPosts}
      >
        <TagPosts />
      </TagPostsProvider>
    </div>
  );
}
