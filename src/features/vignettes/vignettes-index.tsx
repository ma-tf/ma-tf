import type { CollectionEntry } from "astro:content";

import { NavButton } from "@components/nav-button";
import { VignetteThumbnail } from "@features/vignettes/vignette-thumbnail";
import { VignetteThumbnailProvider } from "@features/vignettes/vignette-thumbnail-context";
import { cn } from "cn";

const VIGNETTE_NAVIGATION_LINKS = [
  { href: "/", label: "Home" },
  { href: "/blog", label: "Blog" },
  { href: "/projects", label: "Projects" },
  { href: "/photography", label: "Photography" },
  { href: "/graphics", label: "Graphics" },
  { href: "/music", label: "Music" },
];

const NAVIGATION_DELAYS = [
  "animation-delay-1700",
  "animation-delay-1750",
  "animation-delay-1800",
  "animation-delay-1850",
  "animation-delay-1900",
  "animation-delay-1950",
];

function VignettesNavigation() {
  return (
    <nav
      data-parallax={50}
      className="hidden flex-col items-stretch gap-1 md:flex"
      aria-label="Section navigation"
    >
      {VIGNETTE_NAVIGATION_LINKS.map(({ href, label }, index) => (
        <NavButton
          key={href}
          href={href}
          variant="solid"
          className={cn("animate-fade-in", NAVIGATION_DELAYS[index])}
        >
          {label}
        </NavButton>
      ))}
    </nav>
  );
}

export function VignettesIndex({
  vignettes,
  activeVignette,
}: {
  vignettes: CollectionEntry<"vignettes">["data"][];
  activeVignette: CollectionEntry<"vignettes">["data"];
}) {
  return (
    <div className="flex flex-col md:flex-row md:flex-wrap md:items-start md:justify-between md:gap-4 md:px-8">
      <div
        data-parallax={30}
        className="flex flex-col md:grid md:grid-cols-3 md:gap-x-8 md:gap-y-2"
      >
        {vignettes.map((vignette, index) => (
          <VignetteThumbnailProvider
            key={vignette.id}
            vignette={vignette}
            index={index}
            isActive={vignette.slug === activeVignette.slug}
          >
            <VignetteThumbnail />
          </VignetteThumbnailProvider>
        ))}
      </div>
      <VignettesNavigation />
    </div>
  );
}
