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
  { href: "/projects", label: "Projects" },
  { href: "/photography", label: "Photography" },
  { href: "/vignettes", label: "Vignettes" },
  { href: "/graphics", label: "Graphics" },
] as const;

const MUSIC_NAVIGATION_DELAYS = [
  "animation-delay-250",
  "animation-delay-300",
  "animation-delay-350",
  "animation-delay-400",
  "animation-delay-450",
  "animation-delay-500",
] as const;

const MUSIC_COLUMN_STAGGERS = [
  "animation-stagger-0",
  "animation-stagger-150",
  "animation-stagger-300",
] as const;

export function MusicBackdrop({ className, style, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "absolute inset-y-0 -right-(--page-scrollbar-gutter) box-content w-0 animate-fade-in bg-taupe-400/70 pr-(--page-scrollbar-gutter) lg:w-(--music-backdrop-width) dark:bg-taupe-800/70",
        className,
      )}
      style={{ "--music-backdrop-width": "max(25%, calc(50% - 480px))", ...style } as CSSProperties}
      {...props}
    />
  );
}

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
        "animate-fade-up text-right text-7xl animation-delay-100 min-[360px]:text-8xl sm:text-9xl md:text-10xl lg:text-11xl",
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
      className="flex w-fit flex-col items-stretch gap-1 self-end md:w-full md:flex-row md:flex-wrap md:justify-end"
      aria-label="Section navigation"
    >
      {MUSIC_NAVIGATION_LINKS.map(({ href, label }, index) => (
        <NavButton
          key={href}
          href={href}
          className={cn("animate-fade-in", MUSIC_NAVIGATION_DELAYS[index])}
        >
          {label}
        </NavButton>
      ))}
    </nav>
  );
}

export function MusicColumn({
  children,
  className,
  index,
  ...props
}: ComponentProps<"div"> & { index: number }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4",
        MUSIC_COLUMN_STAGGERS[Math.min(index, MUSIC_COLUMN_STAGGERS.length - 1)],
        className,
      )}
      {...props}
    >
      {children}
    </div>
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
    <p data-fold="" className={cn("indent-8 text-xl md:text-xl lg:text-2xl", className)} {...props}>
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
        data-fold=""
        className={cn("block w-full animate-fade-up-16/300 animation-delay-1400", className)}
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
