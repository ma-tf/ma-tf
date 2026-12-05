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

const PROJECT_ENTRANCE_STAGGERS = [
  "animation-stagger-0",
  "animation-stagger-50",
  "animation-stagger-100",
  "animation-stagger-150",
  "animation-stagger-200",
  "animation-stagger-250",
  "animation-stagger-300",
  "animation-stagger-350",
  "animation-stagger-400",
  "animation-stagger-450",
  "animation-stagger-500",
  "animation-stagger-550",
  "animation-stagger-600",
  "animation-stagger-650",
  "animation-stagger-700",
  "animation-stagger-750",
  "animation-stagger-800",
  "animation-stagger-850",
  "animation-stagger-900",
  "animation-stagger-950",
  "animation-stagger-1000",
  "animation-stagger-1050",
  "animation-stagger-1100",
  "animation-stagger-1150",
  "animation-stagger-1200",
  "animation-stagger-1250",
  "animation-stagger-1300",
] as const;

const PROJECT_TYPING_DELAY = 3050;

function projectStagger(index: number) {
  return PROJECT_ENTRANCE_STAGGERS[Math.min(index, PROJECT_ENTRANCE_STAGGERS.length - 1)];
}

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
    <h2
      className={cn(
        "animate-fade-in text-4xl animation-delay-600 md:text-7xl lg:text-8xl",
        className,
      )}
      {...props}
    >
      {children}
      <TitleStop />
    </h2>
  );
}

export function ProjectsNavigation() {
  return (
    <nav
      className="flex w-fit animate-fade-in flex-col items-stretch gap-1 animation-delay-650"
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
      className={cn("relative flex flex-col border-t border-transparent", className)}
      {...props}
    >
      <ProjectSeparator className="-top-px" index={0} />
      {children}
    </div>
  );
}

function ProjectSeparator({ className, index }: { className: string; index: number }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "absolute inset-x-0 animate-fade-in border-t border-border animation-delay-800",
        projectStagger(index),
        className,
      )}
    />
  );
}

export function ProjectRow({
  children,
  className,
  separatorStep,
  ...props
}: ComponentProps<"article"> & { separatorStep: number }) {
  return (
    <article
      className={cn(
        "group/project relative flex flex-col gap-2 border-b border-transparent py-12 md:flex-row md:items-center md:gap-8",
        className,
      )}
      {...props}
    >
      {children}
      <ProjectSeparator className="-bottom-px" index={separatorStep} />
    </article>
  );
}

export function ProjectRowNumber({
  children,
  className,
  index,
  ...props
}: ComponentProps<"span"> & { index: number }) {
  return (
    <span
      className={cn(
        "shrink-0 animate-fade-up text-sm text-page-accent animation-delay-2250",
        projectStagger(index),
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
  index,
  ...props
}: ComponentProps<"h3"> & { href: string; index: number }) {
  return (
    <h3
      className={cn(
        "animate-fade-up-24 font-heading text-8xl font-medium animation-delay-2650 md:flex-1",
        projectStagger(index),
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
      data-typewriter=""
      data-typewriter-delay={PROJECT_TYPING_DELAY}
      data-typewriter-caret="off"
      className={cn(
        "animate-fade-up-0/0 text-sm text-muted-foreground animation-delay-3050",
        className,
      )}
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
  position,
  ...props
}: ComponentProps<"li"> & { index: number; position: number }) {
  return (
    <li
      className={cn("flex animate-fade-up animation-delay-800", projectStagger(index), className)}
      {...props}
    >
      <span className="inline-flex cursor-default items-center border border-border px-1.5 py-0.5 text-2xs tracking-wider text-muted-foreground uppercase transition-[color,border-color,transform,translate] duration-150 ease-out hover:-translate-y-0.5 hover:border-foreground hover:text-foreground motion-reduce:hover:translate-none">
        <span
          className={cn(
            "animate-fade-up animation-delay-3050 group-has-[.typewriter-active]/project:animation-delay-0 group-has-[.typewriter-active:not([data-typewriter-done])]/project:animate-none group-has-[.typewriter-active:not([data-typewriter-done])]/project:opacity-0",
            projectStagger(position),
          )}
        >
          {children}
        </span>
      </span>
    </li>
  );
}
