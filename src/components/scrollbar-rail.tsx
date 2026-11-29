import type { Ref } from "react";

import { cn } from "cn";

const TONES = {
  page: {
    rail: "[--page-scrollbar-ink:var(--page-accent-deep,var(--foreground))] dark:[--page-scrollbar-ink:var(--page-accent,var(--foreground))]",
    carrier: "drop-shadow-xs drop-shadow-black/45 dark:drop-shadow-chrome",
  },
  video: {
    rail: "[--page-scrollbar-ink:var(--color-vignettes-video-ink)]",
    carrier: "drop-shadow-chrome",
  },
};

export function ScrollbarRail({
  className,
  tone = "page",
  root = false,
  ref,
}: {
  className?: string;
  tone?: keyof typeof TONES;
  root?: boolean;
  ref?: Ref<HTMLDivElement>;
}) {
  return (
    <div
      ref={ref}
      data-page-scrollbar={root ? "root" : ""}
      aria-hidden="true"
      className={cn("group touch-none select-none", TONES[tone].rail, className)}
    >
      <div
        data-page-scrollbar-track
        className="absolute inset-y-0 left-1/2 -ml-px w-px bg-(--page-scrollbar-ink)/40"
      />
      <div
        data-page-scrollbar-carrier
        className={cn(
          "pointer-events-none absolute inset-0 page-scrollbar-travel",
          TONES[tone].carrier,
        )}
      >
        <div
          data-page-scrollbar-thumb
          className="absolute top-0 left-1/2 w-1.5 -translate-x-1/2 inset-shadow-chip transition-[width] duration-150 ease-(--ease-out-cubic) group-hover:w-2 group-data-dragging:w-2 after:absolute after:inset-x-px after:top-1/2 after:-mt-1 after:h-1.75 motion-reduce:transition-none"
        />
      </div>
    </div>
  );
}
