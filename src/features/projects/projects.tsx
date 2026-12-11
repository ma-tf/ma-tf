import type { CSSProperties, ComponentProps } from "react";

import { Link } from "@components/link";
import { SectionNav } from "@components/section-nav";
import { TitleStop } from "@components/title-stop";
import { stagger } from "@lib/stagger";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { cn } from "cn";

const PROJECT_TYPING_DELAY = 3050;

const PROJECT_STAGGER_STEP_MS = 50;
const PROJECT_STAGGER_CEILING_MS = 1300;
const projectStagger = stagger(
  0,
  PROJECT_STAGGER_STEP_MS,
  PROJECT_STAGGER_CEILING_MS / PROJECT_STAGGER_STEP_MS,
);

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
      data-fold="settle"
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
        "animate-fade-up text-4xl animation-delay-600 md:text-7xl lg:text-8xl",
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
    <SectionNav
      path="/projects"
      entrance="animate-fade-up"
      delay={stagger(650, 50)}
      className="flex w-fit flex-col items-stretch gap-1"
    />
  );
}

export function ProjectsContent({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-parallax={20}
      className={cn("relative flex flex-col border-t border-transparent", className)}
      {...props}
    >
      <ProjectSeparator data-fold="settle" className="-top-px" index={0} />
      {children}
    </div>
  );
}

function ProjectSeparator({
  className,
  index,
  ...props
}: ComponentProps<"span"> & { className: string; index: number }) {
  return (
    <span
      aria-hidden="true"
      {...props}
      className={cn(
        "absolute inset-x-0 animate-fade-in border-t border-border animation-delay-800",
        className,
      )}
      style={{ "--entrance-stagger": projectStagger(index) } as CSSProperties}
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
      data-fold="settle"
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
  style,
  ...props
}: ComponentProps<"span"> & { index: number }) {
  return (
    <span
      className={cn(
        "shrink-0 animate-fade-up text-sm text-page-accent animation-delay-2250",
        className,
      )}
      style={{ "--entrance-stagger": projectStagger(index), ...style } as CSSProperties}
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
  style,
  ...props
}: ComponentProps<"h3"> & { href: string; index: number }) {
  return (
    <h3
      className={cn(
        "animate-fade-up-24 font-heading text-8xl font-medium animation-delay-2650 md:flex-1",
        className,
      )}
      style={{ "--entrance-stagger": projectStagger(index), ...style } as CSSProperties}
      {...props}
    >
      <Link
        href={href}
        data-sfx="hover"
        data-sfx-enter="hover"
        className="inline-flex items-center gap-1 font-bold text-foreground hover:text-page-accent dark:text-foreground dark:hover:text-page-accent"
      >
        {children}
        <ArrowSquareOutIcon className="size-4 shrink-0" aria-hidden="true" />
      </Link>
    </h3>
  );
}

// Held hidden until typing starts, so the text never shows before the script hides it; without
// JavaScript it shows at the same delay. Typing changes only opacity, so the row keeps its size.
export function ProjectRowBody({ children, className, style, ...props }: ComponentProps<"p">) {
  return (
    <p
      data-typewriter=""
      data-typewriter-delay={PROJECT_TYPING_DELAY}
      data-typewriter-caret="off"
      className={cn("animate-fade-up-0/0 text-sm text-muted-foreground", className)}
      style={{ "--delay": `${PROJECT_TYPING_DELAY}ms`, ...style } as CSSProperties}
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
  style,
  ...props
}: ComponentProps<"li"> & { index: number; position: number }) {
  // Entrance and hover lift sit on separate elements: the entrance's filled `translate` would
  // override a lift. Text gates on the row's description, so a skip shows every tag.
  return (
    <li
      className={cn("flex animate-fade-up animation-delay-800", className)}
      style={{ "--entrance-stagger": projectStagger(index), ...style } as CSSProperties}
      {...props}
    >
      <span
        data-sfx="hover"
        data-sfx-enter="pill"
        className="inline-flex cursor-default items-center border border-border px-1.5 py-0.5 text-2xs tracking-wider text-muted-foreground uppercase transition-[color,border-color,transform,translate] duration-150 ease-out hover:-translate-y-0.5 hover:border-foreground hover:text-foreground motion-reduce:hover:translate-none"
      >
        <span
          className="animate-fade-up group-has-[.typewriter-active]/project:animation-delay-0! group-has-[.typewriter-active:not([data-typewriter-done])]/project:animate-none group-has-[.typewriter-active:not([data-typewriter-done])]/project:opacity-0"
          style={
            {
              "--delay": `${PROJECT_TYPING_DELAY}ms`,
              "--entrance-stagger": projectStagger(position),
            } as CSSProperties
          }
        >
          {children}
        </span>
      </span>
    </li>
  );
}
