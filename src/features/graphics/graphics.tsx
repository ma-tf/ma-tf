import type { PerSection } from "@lib/page-inventory";
import type { ComponentProps } from "react";

import { SectionNav } from "@components/section-nav";
import { cn } from "cn";

const GRAPHICS_NAVIGATION_DELAYS: PerSection<string> = [
  "animation-delay-100",
  "animation-delay-150",
  "animation-delay-200",
  "animation-delay-250",
  "animation-delay-300",
  "animation-delay-350",
];

export function Graphics({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("relative flex flex-col items-center gap-8 py-8", className)} {...props}>
      {children}
    </div>
  );
}

export function GraphicsContent({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div data-parallax={30} className={cn("max-w-2xl px-8", className)} {...props}>
      {children}
    </div>
  );
}

export function GraphicsTitle({ children, className, ...props }: ComponentProps<"h2">) {
  return (
    <h2 className={cn("animate-fade-up text-lg", className)} {...props}>
      {children}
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
      delays={GRAPHICS_NAVIGATION_DELAYS}
      data-parallax={50}
      className="flex w-fit flex-col items-stretch gap-1 md:absolute md:top-8 md:right-8"
    />
  );
}
