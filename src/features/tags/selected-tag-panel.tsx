import type { PlainPost } from "@features/blog/post-data";
import type { Tag } from "@features/tags/tag-data";
import type { CSSProperties, ComponentProps } from "react";

import { NavButton } from "@components/nav-button";
import { TitleStop } from "@components/title-stop";
import { TagPostsProvider, useTagPosts } from "@features/tags/tag-posts-context";
import { ArrowLeftIcon, ArrowRightIcon } from "@phosphor-icons/react";
import { cn } from "cn";
import { useEffect, useRef } from "react";

function TagPostsPagination() {
  const { currentPage, totalPages, goToPage, groups, paged } = useTagPosts();
  const rows = groups.reduce((count, group) => count + group.posts.length, 0);
  const delay =
    MONTH_DATE_START +
    groups.length * MONTH_DATE_STEP +
    (rows - 1) * POST_ROW_STEP +
    POST_ROW_DURATION;
  return (
    <nav
      aria-label="Tag posts pages"
      className={cn("flex w-fit items-center gap-3 md:gap-2", !paged && "animate-fade-up")}
      style={paged ? undefined : ({ "--delay": `${delay}ms` } as CSSProperties)}
    >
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
      className={cn(
        "scrollbar-hidden flex min-h-0 min-w-0 flex-col gap-4 md:overflow-y-auto",
        className,
      )}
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

const MONTH_MARKER_DELAYS = [
  "animation-delay-2050",
  "animation-delay-2100",
  "animation-delay-2150",
  "animation-delay-2200",
  "animation-delay-2250",
  "animation-delay-2300",
  "animation-delay-2350",
  "animation-delay-2400",
  "animation-delay-2450",
  "animation-delay-2500",
];

function TagPostsMonthMarker({
  index,
  className,
  ...props
}: ComponentProps<"span"> & { index: number }) {
  const { paged } = useTagPosts();
  return (
    <span
      className={cn(
        !paged && "animate-fade-in",
        !paged && MONTH_MARKER_DELAYS[Math.min(index, MONTH_MARKER_DELAYS.length - 1)],
        className,
      )}
      {...props}
    >
      ::
    </span>
  );
}

const MONTH_DATE_START = 3500;
const MONTH_DATE_STEP = 210;
const POST_ROW_STEP = 50;
const POST_ROW_DURATION = 150;

const MONTH_DATE_DELAYS = [
  "animation-delay-3500",
  "animation-delay-3710",
  "animation-delay-3920",
  "animation-delay-4130",
  "animation-delay-4340",
  "animation-delay-4550",
  "animation-delay-4760",
  "animation-delay-4970",
  "animation-delay-5180",
  "animation-delay-5390",
];

const MONTH_DATE_CHAR_STAGGERS = [
  "animation-stagger-0",
  "animation-stagger-30",
  "animation-stagger-60",
  "animation-stagger-90",
  "animation-stagger-120",
  "animation-stagger-150",
  "animation-stagger-180",
];

function TagPostsMonthDate({ date, index }: { date: string; index: number }) {
  const { paged } = useTagPosts();
  if (paged) return date;
  return date.split("").map((character, position) => (
    <span
      key={position}
      className={cn(
        "animate-fade-up-0/1",
        MONTH_DATE_DELAYS[Math.min(index, MONTH_DATE_DELAYS.length - 1)],
        MONTH_DATE_CHAR_STAGGERS[position],
      )}
    >
      {character}
    </span>
  ));
}

function TagPostsMonthPosts({ children, className, ...props }: ComponentProps<"ul">) {
  return (
    <ul className={cn("flex min-w-0 flex-col gap-2", className)} {...props}>
      {children}
    </ul>
  );
}

function TagPostRow({
  order,
  children,
  className,
  style,
  ...props
}: ComponentProps<"li"> & { order: number }) {
  const { groups, paged } = useTagPosts();
  const delay = MONTH_DATE_START + groups.length * MONTH_DATE_STEP + order * POST_ROW_STEP;
  return (
    <li
      data-sfx="hover"
      className={cn("group relative min-w-0", !paged && "animate-fade-up", className)}
      style={paged ? style : ({ "--delay": `${delay}ms`, ...style } as CSSProperties)}
      {...props}
    >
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
  const firstRows = groups.map((_, index) =>
    groups.slice(0, index).reduce((count, group) => count + group.posts.length, 0),
  );
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [currentPage]);

  return (
    <div className="flex min-h-0 min-w-0 flex-col gap-4 md:pl-4">
      <TagPostsTitle className="animate-fade-in animation-delay-2200">
        {tagName}
        <TitleStop />
      </TagPostsTitle>
      <TagPostsList ref={listRef}>
        {groups.map(({ key, posts }, index) => (
          <TagPostsMonth key={key}>
            <TagPostsMonthLabel>
              <TagPostsMonthMarker index={index} /> <TagPostsMonthDate date={key} index={index} />
            </TagPostsMonthLabel>
            <TagPostsMonthPosts>
              {posts.map((post, position) => (
                <TagPostRow key={post.slug} order={(firstRows[index] ?? 0) + position}>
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
  { href: "/projects", label: "Projects" },
  { href: "/photography", label: "Photography" },
  { href: "/vignettes", label: "Vignettes" },
  { href: "/graphics", label: "Graphics" },
  { href: "/music", label: "Music" },
];

const NAV_LINK_DELAYS = [
  "animation-delay-2000",
  "animation-delay-2050",
  "animation-delay-2100",
  "animation-delay-2150",
  "animation-delay-2200",
  "animation-delay-2250",
];

function PanelNav() {
  return (
    <nav className="hidden items-center justify-end md:flex">
      <div className="flex flex-col gap-1">
        {NAV_LINKS.map(({ href, label }, index) => (
          <NavButton
            key={href}
            href={href}
            className={cn("animate-fade-in", NAV_LINK_DELAYS[index])}
          >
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
