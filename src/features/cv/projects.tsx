import type { ComponentProps } from "react";

import { Link } from "@components/link";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";
import { cn } from "cn";

export function ProjectsGrid({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("cv-projects grid grid-cols-1 gap-4 md:auto-rows-fr md:grid-cols-2", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function Project({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex h-full break-inside-avoid flex-col gap-3 border border-muted-foreground bg-card p-4",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function ProjectHeader({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("flex flex-col gap-1", className)} {...props}>
      {children}
    </div>
  );
}

export function ProjectTitle({
  children,
  className,
  href,
  ...props
}: ComponentProps<"h3"> & { href: string }) {
  return (
    <h3 className={cn("font-heading text-base leading-snug font-medium", className)} {...props}>
      <Link href={href} className="inline-flex items-center gap-1">
        {children}
        <ArrowSquareOutIcon className="size-3.5 shrink-0" aria-hidden="true" />
      </Link>
    </h3>
  );
}

export function ProjectTopics({ children, className, ...props }: ComponentProps<"ul">) {
  return (
    <ul className={cn("flex list-none flex-wrap gap-1.5", className)} {...props}>
      {children}
    </ul>
  );
}

export function ProjectTopic({ children, className, ...props }: ComponentProps<"li">) {
  return (
    <li
      data-sfx="hover"
      data-sfx-enter="pill"
      className={cn(
        "inline-flex cursor-default items-center border border-border px-1.5 py-0.5 text-2xs tracking-wider text-muted-foreground uppercase transition-[color,border-color,transform,translate] duration-150 ease-out hover:-translate-y-0.5 hover:border-foreground hover:text-foreground motion-reduce:hover:translate-none",
        className,
      )}
      {...props}
    >
      {children}
    </li>
  );
}

export function ProjectContent({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("text-sm text-foreground", className)} {...props}>
      {children}
    </div>
  );
}
