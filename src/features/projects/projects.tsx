import type { ComponentProps } from "react";

import { Link } from "@components/link";
import { NavButton } from "@components/nav-button";
import { TitleStop } from "@components/title-stop";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { cn } from "cn";

const PROJECTS_NAVIGATION_LINKS = [
  { href: "/", label: "Home" },
  { href: "/blog", label: "Blog" },
  { href: "/photography", label: "Photography" },
  { href: "/vignettes", label: "Vignettes" },
  { href: "/graphics", label: "Graphics" },
  { href: "/music", label: "Music" },
] as const;

const PROJECT_ROW_STAGGERS = [
  "animation-stagger-0",
  "animation-stagger-100",
  "animation-stagger-200",
  "animation-stagger-300",
  "animation-stagger-400",
  "animation-stagger-500",
  "animation-stagger-600",
  "animation-stagger-700",
  "animation-stagger-800",
] as const;

const PROJECT_TOPIC_DELAYS = [
  "animation-delay-950",
  "animation-delay-1000",
  "animation-delay-1050",
  "animation-delay-1100",
  "animation-delay-1150",
] as const;

export function Projects({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("mx-auto flex w-full max-w-6xl flex-col gap-8 px-8 py-16", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function ProjectsHeader({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-parallax={30}
      className={cn(
        "flex flex-col items-start gap-4 md:flex-row md:items-center md:justify-between",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function ProjectsTitle({ children, className, ...props }: ComponentProps<"h2">) {
  return (
    <h2 className={cn("animate-fade-up text-4xl md:text-7xl lg:text-8xl", className)} {...props}>
      {children}
      <TitleStop />
    </h2>
  );
}

export function ProjectsNavigation() {
  return (
    <nav
      className="flex w-fit animate-fade-up flex-col items-stretch gap-1 animation-delay-50"
      aria-label="Section navigation"
    >
      {PROJECTS_NAVIGATION_LINKS.map(({ href, label }) => (
        <NavButton key={href} href={href}>
          {label}
        </NavButton>
      ))}
    </nav>
  );
}

export function ProjectsContent({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-parallax={20}
      className={cn(
        "flex animate-fade-in flex-col border-t border-border animation-delay-100",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function ProjectRow({
  children,
  className,
  index,
  ...props
}: ComponentProps<"article"> & { index: number }) {
  return (
    <article
      data-fold=""
      className={cn(
        "flex animate-fade-in flex-col gap-2 border-b border-border py-12 animation-delay-150 md:flex-row md:items-center md:gap-8",
        PROJECT_ROW_STAGGERS[Math.min(index, PROJECT_ROW_STAGGERS.length - 1)],
        className,
      )}
      {...props}
    >
      {children}
    </article>
  );
}

export function ProjectRowNumber({ children, className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "shrink-0 animate-fade-in text-sm text-page-accent animation-delay-500",
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}

export function ProjectRowTitle({
  children,
  className,
  href,
  ...props
}: ComponentProps<"h3"> & { href: string }) {
  return (
    <h3
      className={cn(
        "animate-fade-up-24 font-heading text-8xl font-medium animation-delay-550 md:flex-1",
        className,
      )}
      {...props}
    >
      <Link
        href={href}
        className="inline-flex items-center gap-1 font-bold text-foreground hover:text-page-accent dark:text-foreground dark:hover:text-page-accent"
      >
        {children}
        <ArrowSquareOutIcon className="size-4 shrink-0" aria-hidden="true" />
      </Link>
    </h3>
  );
}

export function ProjectRowBody({ children, className, ...props }: ComponentProps<"p">) {
  return (
    <p
      className={cn("animate-fade-up text-sm text-muted-foreground animation-delay-900", className)}
      {...props}
    >
      {children}
    </p>
  );
}

export function ProjectRowContent({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("flex flex-col gap-3 md:w-96 md:shrink-0", className)} {...props}>
      {children}
    </div>
  );
}

export function ProjectRowTopics({ children, className, ...props }: ComponentProps<"ul">) {
  return (
    <ul className={cn("flex list-none flex-row gap-1.5", className)} {...props}>
      {children}
    </ul>
  );
}

export function ProjectRowTopic({
  children,
  className,
  index,
  ...props
}: ComponentProps<"li"> & { index: number }) {
  return (
    <li
      className={cn(
        "animate-fade-in",
        PROJECT_TOPIC_DELAYS[Math.min(index, PROJECT_TOPIC_DELAYS.length - 1)],
        "inline-flex cursor-default items-center border border-border px-1.5 py-0.5 text-2xs tracking-wider text-muted-foreground uppercase transition-[color,border-color,transform,translate] duration-150 ease-out hover:-translate-y-0.5 hover:border-foreground hover:text-foreground motion-reduce:hover:translate-none",
        className,
      )}
      {...props}
    >
      {children}
    </li>
  );
}
