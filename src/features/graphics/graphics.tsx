import type { ComponentProps } from "react";

import { NavButton } from "@components/nav-button";
import { cn } from "cn";

const GRAPHICS_NAVIGATION_LINKS = [
  { href: "/", label: "Home" },
  { href: "/blog", label: "Blog" },
  { href: "/projects", label: "Projects" },
  { href: "/photography", label: "Photography" },
  { href: "/vignettes", label: "Vignettes" },
  { href: "/music", label: "Music" },
] as const;

const GRAPHICS_NAVIGATION_DELAYS = [
  "animation-delay-100",
  "animation-delay-150",
  "animation-delay-200",
  "animation-delay-250",
  "animation-delay-300",
  "animation-delay-350",
] as const;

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
    <nav
      data-parallax={50}
      className="flex w-fit flex-col items-stretch gap-1 md:absolute md:top-8 md:right-8"
      aria-label="Section navigation"
    >
      {GRAPHICS_NAVIGATION_LINKS.map(({ href, label }, index) => (
        <NavButton
          key={href}
          href={href}
          className={cn("animate-fade-in", GRAPHICS_NAVIGATION_DELAYS[index])}
        >
          {label}
        </NavButton>
      ))}
    </nav>
  );
}
