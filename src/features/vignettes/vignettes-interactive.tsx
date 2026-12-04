import type { CollectionEntry } from "astro:content";

import { ScrollbarRail } from "@components/scrollbar-rail";
import { Spinner } from "@components/ui/spinner";
import { VideoPlayer } from "@features/vignettes/mux-player";
import { vignetteImageUrl } from "@features/vignettes/vignette-thumbnail";
import { bindScrollbar } from "@lib/page-scrollbar";
import { cn } from "cn";
import { useEffect, useRef, useState } from "react";

function VignetteBackground({ slug }: { slug: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-0 animate-fade-in overflow-hidden bg-vignettes-video animation-delay-300">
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
    <div className="relative w-full min-w-0 animate-fade-in animation-delay-700 md:w-2/3">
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
        className="scrollbar-hidden min-h-0 min-w-0 flex-1 animate-fade-up overflow-y-auto text-2xl/9 whitespace-pre-line text-vignettes-video-ink animation-delay-900 page-scrollbar-scroller text-shadow-sm md:text-3xl/11"
      >
        {description}
      </p>
      <div className="relative hidden w-1 shrink-0 animate-fade-in animation-delay-1100 md:block">
        <ScrollbarRail
          ref={railRef}
          tone="video"
          className="absolute inset-y-0 left-1/2 hidden w-(--page-scrollbar-width) -translate-x-1/2 data-scrollable:block"
        />
      </div>
    </div>
  );
}

export function VignettesInteractive({
  activeVignette,
}: {
  activeVignette: CollectionEntry<"vignettes">["data"];
}) {
  return (
    <div
      data-parallax-y={20}
      className="relative left-1/2 ml-(--page-scrollbar-half-gutter) w-screen -translate-x-1/2 animate-fade-in border-y border-vignettes-video-ink animation-delay-100"
    >
      <VignetteBackground slug={activeVignette.slug} />
      <div className="relative z-10 mx-auto w-full max-w-6xl px-8">
        <div className="flex w-full flex-col md:aspect-2/1 md:flex-row">
          <VignetteVideo playbackId={activeVignette.playbackId} slug={activeVignette.slug} />
          <VignetteDescription description={activeVignette.description} />
        </div>
      </div>
    </div>
  );
}
