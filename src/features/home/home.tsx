import type { CSSProperties, ComponentProps } from "react";

import { SectionIndicator } from "@components/section-indicator";
import { HomeCutLines } from "@features/home/home-cut-lines";
import { HomeFragments } from "@features/home/home-fragments";
import { HomeGrid } from "@features/home/home-grid";
import { HomeLight } from "@features/home/home-light";
import { HomePrev } from "@features/home/home-prev";
import { HomeWires } from "@features/home/home-wires";
import { linkTarget } from "@features/vignettes/vignettes-redirect";
import { CDN_BASE } from "@lib/cdn";
import { GLYPH_CLASS } from "@lib/glyph-resolve";
import { HOME_TITLE_GLYPH_OFFSETS, HOME_TITLE_START_MS, HOME_TITLE_STEP_MS } from "@lib/home-load";
import { ownerName } from "@lib/owner";
import { sections, type PerSection } from "@lib/page-inventory";
import { stagger } from "@lib/stagger";
import { cn } from "cn";

const HOME_SECTION_ROWS: PerSection<string> = [
  "-tilt-x-19 tilt-z-53",
  "-translate-x-2 -tilt-x-11 tilt-z-19 md:translate-x-0",
  "-translate-x-3 -tilt-x-4 tilt-z-2 md:translate-x-0",
  "-translate-x-3 tilt-x-4 tilt-z-2 md:translate-x-0",
  "-translate-x-2 tilt-x-11 tilt-z-19 md:translate-x-0",
  "tilt-x-19 tilt-z-53",
];

const homeSectionFlicker = stagger(HOME_TITLE_START_MS, HOME_TITLE_STEP_MS);

function HomeSectionNumber({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "section-number font-mono text-2xs tracking-widest text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function HomeSectionRow({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "section group pointer-events-none flex items-center gap-8 transition-opacity duration-150 focus-within:z-10 hover:z-10 motion-reduce:transition-none",
        className,
      )}
      data-cursor-anchor
      {...props}
    >
      {children}
    </div>
  );
}

function HomeSectionTitleLink({ children, className, ...props }: ComponentProps<"a">) {
  return (
    <a
      className={cn("font-heading text-6xl font-semibold tracking-tighter md:text-8xl", className)}
      {...props}
    >
      {children}
    </a>
  );
}

function HomeSectionTitle({
  children,
  className,
  "data-wash": dataWash,
  flickerDelay,
  glyphOffset = 0,
  ...props
}: Omit<ComponentProps<"a">, "children"> & {
  children: string;
  "data-wash"?: string;
  flickerDelay?: string | undefined;
  glyphOffset?: number | undefined;
}) {
  return (
    <span
      className="group/title pointer-events-auto relative flex items-center focus-within:z-10 hover:z-10"
      data-title
      data-sfx="hover focus leave press"
      data-sfx-enter="up"
      data-sfx-leave="down"
      data-sfx-max={500}
      data-sfx-settle
      data-fragments-avoid
      data-parallax={10}
      data-wash={dataWash}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-0 mt-1 -ml-11 h-42 w-59 -translate-y-1/2"
      />
      <span className="flex items-center transition-transform duration-150 group-focus-within/title:translate-x-20 group-focus-within/title:delay-(--open-delay) group-hover/title:translate-x-20 group-hover/title:delay-(--open-delay) motion-reduce:transition-none">
        <HomeSectionTitleLink className={cn("relative pl-4 md:pl-12", className)} {...props}>
          <span
            aria-hidden="true"
            data-fragments-avoid
            className="pointer-events-none absolute top-1/2 left-0 z-10 mt-1 -ml-5 w-49 -translate-y-1/2 md:-ml-1"
          >
            <img
              src={`${CDN_BASE}/misc/home-page-dec2.png`}
              alt=""
              aria-hidden="true"
              loading="eager"
              decoding="async"
              width={196}
              height={156}
              className="block w-49 mask-b-from-33% mask-b-to-66% p-2 brightness-75 contrast-125 drop-shadow-chrome group-hover/title:mask-none"
            />
            <HomeLight wash={dataWash} />
            <span
              aria-hidden="true"
              data-wire-landing
              className="absolute top-4.5 left-4.5 h-0 w-0"
            />
            <span
              aria-hidden="true"
              data-wire-landing
              className="absolute top-4.5 left-7 h-0 w-0"
            />
          </span>
          <span
            aria-hidden="true"
            className="absolute top-1/2 -right-5 left-1 -mt-1.5 h-22 -translate-y-1/2 bg-muted/50 md:left-4.5 md:mt-1 md:h-28"
          />
          <span
            className="relative inline animate-fade-in"
            style={{ "--delay": flickerDelay } as CSSProperties}
          >
            <HomeSectionGlyphs offset={glyphOffset} title={children} />
          </span>
        </HomeSectionTitleLink>
      </span>
    </span>
  );
}

function HomeSectionDecorators() {
  return (
    <>
      <SectionIndicator className="invisible" />
      <HomeSectionNumber className="invisible" />
    </>
  );
}

function HomeSectionGlyphs({ offset, title }: { offset: number; title: string }) {
  return Array.from(title, (letter, index) => ({ letter, index: offset + index })).map(
    ({ letter, index }) => (
      <span key={index} className={GLYPH_CLASS} data-glyph={letter} data-glyph-index={index}>
        {letter}
      </span>
    ),
  );
}

function HomeTitle() {
  return <h1 className="sr-only">{ownerName}</h1>;
}

export function HomePage() {
  return (
    <div
      className="relative isolate wash-state flex flex-1 flex-col overflow-clip perspective-midrange"
      data-home-shell
    >
      <HomeTitle />
      <HomeGrid />
      <HomeCutLines />
      <HomeWires />
      <HomeFragments />
      <nav
        aria-label="Sections"
        className="relative z-10 mt-9 -ml-28 flex w-3xl shrink-0 flex-col gap-y-10 px-16 py-16 perspective-distant sm:-ml-14 md:absolute md:top-1/2 md:mt-0 md:ml-0 md:w-auto md:-translate-y-1/2 md:gap-y-8 md:py-0 md:perspective-midrange has-[[data-title]:focus-within]:[&>div:not(:has([data-title]:hover,[data-title]:focus-within))]:opacity-35 has-[[data-title]:hover]:[&>div:not(:has([data-title]:hover,[data-title]:focus-within))]:opacity-35"
      >
        {sections.map(({ path, label, wash }, index) => (
          <HomeSectionRow key={path} className={HOME_SECTION_ROWS[index]}>
            <HomeSectionDecorators />
            <HomeSectionTitle
              flickerDelay={homeSectionFlicker(index)}
              data-wash={wash}
              href={linkTarget(path)}
              glyphOffset={HOME_TITLE_GLYPH_OFFSETS[index]}
            >
              {label}
            </HomeSectionTitle>
          </HomeSectionRow>
        ))}
      </nav>
      <HomePrev />
    </div>
  );
}
