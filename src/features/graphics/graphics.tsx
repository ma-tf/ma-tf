import type { ComponentProps } from "react";

import { SectionNav } from "@components/section-nav";
import { TitleStop } from "@components/title-stop";
import { stagger } from "@lib/stagger";
import { cn } from "cn";

export function Graphics({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "relative flex flex-1 flex-col items-center justify-center gap-8 py-8",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function GraphicsContent({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div data-parallax={30} className={cn("max-w-2xl px-8 text-center", className)} {...props}>
      {children}
    </div>
  );
}

export function GraphicsTitle({ children, className, ...props }: ComponentProps<"h2">) {
  return (
    <h2 className={cn("animate-fade-up text-6xl", className)} {...props}>
      {children}
      <TitleStop />
    </h2>
  );
}

export function GraphicsDescription({ children, className, ...props }: ComponentProps<"p">) {
  return (
    <p
      className={cn("animate-fade-up text-muted-foreground animation-delay-50", className)}
      {...props}
    >
      {children}
    </p>
  );
}

export function GraphicsNavigation() {
  return (
    <SectionNav
      path="/graphics"
      entrance="animate-fade-up"
      delay={stagger(100, 50)}
      data-parallax={50}
      className="flex w-fit flex-col items-stretch gap-1 md:absolute md:top-8 md:right-8"
    />
  );
}
