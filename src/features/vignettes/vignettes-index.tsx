import type { PerSection } from "@lib/page-inventory";
import type { CollectionEntry } from "astro:content";

import { SectionNav } from "@components/section-nav";
import { VignetteThumbnail } from "@features/vignettes/vignette-thumbnail";
import { VignetteThumbnailProvider } from "@features/vignettes/vignette-thumbnail-context";

const NAVIGATION_DELAYS: PerSection<string> = [
  "animation-delay-1700",
  "animation-delay-1750",
  "animation-delay-1800",
  "animation-delay-1850",
  "animation-delay-1900",
  "animation-delay-1950",
];

function VignettesNavigation() {
  return (
    <SectionNav
      path="/vignettes"
      entrance="animate-fade-up"
      delays={NAVIGATION_DELAYS}
      variant="solid"
      data-parallax={50}
      className="hidden flex-col items-stretch gap-1 md:flex"
    />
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
