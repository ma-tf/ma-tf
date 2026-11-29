import type { ComponentProps, CSSProperties } from "react";

import { NavButton } from "@components/nav-button";
import { ShakeButton } from "@components/shake-button";
import { TitleStop } from "@components/title-stop";
import { CDN_BASE } from "@lib/cdn";
import { cn } from "cn";

const WALKMAN_SRC = `${CDN_BASE}/music/walkman.png`;
const TAPE_SOUND = `${CDN_BASE}/music/tape.ogg`;

const MUSIC_NAVIGATION_LINKS = [
  { href: "/", label: "Home" },
  { href: "/blog", label: "Blog" },
  { href: "/photography", label: "Photography" },
  { href: "/vignettes", label: "Vignettes" },
] as const;

export function Music({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex w-full max-w-360 flex-col justify-center self-center px-8 py-24 lg:w-3/4 lg:border-r lg:border-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function MusicContent({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-parallax={20}
      className={cn("grid grid-cols-1 gap-6 md:grid-cols-3", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function MusicTitle({ children, className, ...props }: ComponentProps<"h2">) {
  return (
    <h2
      className={cn(
        "animate-fade-up text-right text-7xl min-[360px]:text-8xl sm:text-9xl md:text-10xl lg:text-11xl",
        className,
      )}
      {...props}
    >
      {children}
      <TitleStop />
    </h2>
  );
}

export function MusicHeader({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div data-parallax={30} className={cn("flex flex-col py-8", className)} {...props}>
      {children}
    </div>
  );
}

export function MusicNavigation() {
  return (
    <nav
      className="flex w-fit animate-fade-up flex-col items-stretch gap-1 self-end animation-delay-50 md:w-full md:flex-row md:flex-wrap md:justify-end"
      aria-label="Section navigation"
    >
      {MUSIC_NAVIGATION_LINKS.map(({ href, label }) => (
        <NavButton key={href} href={href}>
          {label}
        </NavButton>
      ))}
    </nav>
  );
}

export function MusicEmphasis({ children, className, ...props }: ComponentProps<"em">) {
  return (
    <em className={cn("text-page-accent", className)} {...props}>
      {children}
    </em>
  );
}

export function MusicDescription({ children, className, ...props }: ComponentProps<"p">) {
  return (
    <p className={cn("indent-8 text-xl md:text-xl lg:text-2xl", className)} {...props}>
      {children}
    </p>
  );
}

export function MusicWalkman({ className, ...props }: ComponentProps<"button">) {
  return (
    <div data-parallax={50} className="mx-auto mt-16 w-32">
      <ShakeButton
        sound={TAPE_SOUND}
        aria-label="Shake the Sony WM-D6C"
        className={cn("block w-full", className)}
        {...props}
      >
        <div
          className="relative isolate mask-(--walkman-mask) mask-contain mask-center mask-no-repeat"
          style={{ "--walkman-mask": `url(${WALKMAN_SRC})` } as CSSProperties}
        >
          <img
            src={WALKMAN_SRC}
            alt="Sony WM-D6C Walkman Professional cassette recorder"
            width={231}
            height={126}
            loading="lazy"
            decoding="async"
            className="block h-auto w-full grayscale"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-taupe-400 mix-blend-color dark:bg-taupe-800"
          />
        </div>
      </ShakeButton>
    </div>
  );
}
