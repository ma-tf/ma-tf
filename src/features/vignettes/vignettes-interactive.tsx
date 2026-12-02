import type { CollectionEntry } from "astro:content";

import { NavButton } from "@components/nav-button";
import { ScrollbarRail } from "@components/scrollbar-rail";
import { Spinner } from "@components/ui/spinner";
import { VideoPlayer } from "@features/vignettes/mux-player";
import { VignetteThumbnail, vignetteImageUrl } from "@features/vignettes/vignette-thumbnail";
import { VignetteThumbnailProvider } from "@features/vignettes/vignette-thumbnail-context";
import { VIGNETTE_NAVIGATION_LINKS } from "@features/vignettes/vignettes-menu";
import { bindScrollbar } from "@lib/page-scrollbar";
import { cn } from "cn";
import { useEffect, useRef, useState } from "react";

function VignetteBackground({ slug }: { slug: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-vignettes-video">
      <img
        src={vignetteImageUrl(slug, "backdrop")}
        alt=""
        aria-hidden="true"
        className="size-full object-cover opacity-10 grayscale"
      />
    </div>
  );
}

function VignetteVideo({ playbackId, slug }: { playbackId: string; slug: string }) {
  const [loading, setLoading] = useState(true);

  return (
    <div className="relative w-full min-w-0 md:w-2/3">
      <VideoPlayer
        className="w-full"
        playbackId={playbackId}
        poster={vignetteImageUrl(slug, "poster")}
        onLoadStart={() => setLoading(true)}
        onCanPlay={() => setLoading(false)}
      />
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Spinner size="xl" />
        </div>
      )}
    </div>
  );
}

function VignetteDescription({
  description,
  className,
}: {
  description: string;
  className?: string;
}) {
  const descriptionRef = useRef<HTMLParagraphElement>(null);
  const railRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scroller = descriptionRef.current;
    const rail = railRef.current;
    if (!scroller || !rail) return;
    return bindScrollbar(rail, scroller)?.release;
  }, [description]);

  return (
    <div
      className={cn(
        "relative flex min-h-0 w-full overflow-hidden py-4 pl-4 page-scrollbar-scope md:h-full md:w-1/3 md:overflow-visible",
        className,
      )}
    >
      <p
        ref={descriptionRef}
        className="scrollbar-hidden min-h-0 min-w-0 flex-1 overflow-y-auto text-2xl/9 whitespace-pre-line text-vignettes-video-ink page-scrollbar-scroller text-shadow-sm md:text-3xl/11"
      >
        {description}
      </p>
      <div className="relative hidden w-1 shrink-0 md:block">
        <ScrollbarRail
          ref={railRef}
          tone="video"
          className="absolute inset-y-0 left-1/2 hidden w-(--page-scrollbar-width) -translate-x-1/2 data-scrollable:block"
        />
      </div>
    </div>
  );
}

function VignettesNavigation() {
  return (
    <nav
      data-parallax={50}
      className="hidden flex-col items-stretch gap-1 md:flex"
      aria-label="Section navigation"
    >
      {VIGNETTE_NAVIGATION_LINKS.map(({ href, label }) => (
        <NavButton key={href} href={href} variant="solid">
          {label}
        </NavButton>
      ))}
    </nav>
  );
}

export function VignettesInteractive({
  vignettes,
  activeVignette,
}: {
  vignettes: CollectionEntry<"vignettes">["data"][];
  activeVignette: CollectionEntry<"vignettes">["data"];
}) {
  return (
    <>
      <div
        data-parallax-y={20}
        className="relative left-1/2 ml-(--page-scrollbar-half-gutter) w-screen -translate-x-1/2 border-y border-vignettes-video-ink"
      >
        <VignetteBackground slug={activeVignette.slug} />
        <div className="relative z-10 mx-auto w-full max-w-6xl px-8">
          <div className="flex w-full flex-col md:aspect-2/1 md:flex-row">
            <VignetteVideo playbackId={activeVignette.playbackId} slug={activeVignette.slug} />
            <VignetteDescription description={activeVignette.description} />
          </div>
        </div>
      </div>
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
    </>
  );
}
