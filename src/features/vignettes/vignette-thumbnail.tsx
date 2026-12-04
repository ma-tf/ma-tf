import type { ComponentProps } from "react";

import { useVignetteThumbnail } from "@features/vignettes/vignette-thumbnail-context";
import { CDN_BASE } from "@lib/cdn";
import { CaretRightIcon, PlayIcon } from "@phosphor-icons/react";
import { cn } from "cn";

const VIGNETTE_DESKTOP_OFFSET_CLASSES = [
  "md:translate-x-0",
  "md:translate-x-4",
  "md:translate-x-8",
];

const VIGNETTE_THUMBNAIL_STAGGERS = [
  "animation-stagger-0",
  "animation-stagger-50",
  "animation-stagger-100",
  "animation-stagger-150",
  "animation-stagger-200",
  "animation-stagger-250",
  "animation-stagger-300",
  "animation-stagger-350",
  "animation-stagger-400",
] as const;

export function vignetteImageUrl(slug: string, kind: "backdrop" | "poster" | "thumb") {
  return `${CDN_BASE}/vignettes/${slug}-${kind}.avif`;
}

function VignetteThumbnailButton({ children, className, ...props }: ComponentProps<"a">) {
  const { isActive } = useVignetteThumbnail();

  return (
    <a
      data-sfx="hover focus"
      className={cn(
        "group block w-full min-w-0 cursor-pointer border-b border-foreground/20 px-4 py-3 text-left md:w-auto md:border-b-0 md:px-0 md:py-0",
        isActive && "bg-foreground text-background md:bg-transparent md:text-inherit",
        className,
      )}
      {...props}
    >
      <div className="flex min-w-0 items-center gap-3 transition-transform duration-150 md:items-start md:gap-2 md:group-hover:-translate-y-0.5">
        {children}
      </div>
    </a>
  );
}

function VignetteThumbnailMedia({ children, className, ...props }: ComponentProps<"div">) {
  const { isActive } = useVignetteThumbnail();

  return (
    <div
      className={cn(
        "shrink-0 vignette-thumb-outline thumb-outline-transparent group-hover:thumb-outline-muted-foreground group-focus-visible:thumb-outline-muted-foreground",
        isActive && "thumb-outline-background md:thumb-outline-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

function VignetteThumbnailDetails({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("min-w-0 text-sm", className)} {...props}>
      {children}
    </div>
  );
}

function VignetteThumbnailHeader({ children, className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("flex items-center gap-1", className)} {...props}>
      {children}
    </div>
  );
}

function VignetteThumbnailSummary({ children, className, ...props }: ComponentProps<"span">) {
  const { isActive } = useVignetteThumbnail();

  return (
    <span
      className={cn(
        "block text-sm text-muted-foreground lowercase transition-colors duration-150 group-hover:text-foreground md:text-2xs",
        isActive && "text-background md:text-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}

function VignetteThumbnailTitle({ children, className, ...props }: ComponentProps<"span">) {
  const { isActive } = useVignetteThumbnail();

  return (
    <span
      className={cn(
        "text-base font-medium text-muted-foreground lowercase transition-colors duration-150 group-hover:text-page-accent md:text-xs",
        isActive && "text-background md:text-foreground",
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}

function VignetteThumbnailIcon({ children, className, ...props }: ComponentProps<"span">) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-4 shrink-0 place-items-center border border-foreground bg-background text-foreground transition-colors duration-150 group-hover:border-page-accent group-hover:bg-page-accent group-hover:text-background md:size-3",
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}

export function VignetteThumbnail() {
  const { vignette, index, isActive } = useVignetteThumbnail();
  const rowIndex = Math.floor(index / 3);

  return (
    <VignetteThumbnailButton
      href={`/vignettes/${vignette.slug}`}
      data-fold=""
      className={cn(
        VIGNETTE_DESKTOP_OFFSET_CLASSES[rowIndex],
        VIGNETTE_THUMBNAIL_STAGGERS[Math.min(index, VIGNETTE_THUMBNAIL_STAGGERS.length - 1)],
      )}
      aria-label={`Show vignette ${vignette.order}`}
      aria-current={isActive ? "page" : undefined}
    >
      <VignetteThumbnailMedia className="animate-fade-in animation-delay-1200">
        <span className="block overflow-hidden cut-corner">
          <img
            src={vignetteImageUrl(vignette.slug, "thumb")}
            alt={`Vignette ${vignette.order}`}
            loading="lazy"
            className="block aspect-5/3 w-24 object-cover transition-transform duration-150 group-hover:scale-110 md:w-12"
          />
        </span>
      </VignetteThumbnailMedia>
      <VignetteThumbnailDetails className="animate-fade-up animation-delay-1450">
        <VignetteThumbnailHeader>
          <VignetteThumbnailTitle>{vignette.id}</VignetteThumbnailTitle>
          <VignetteThumbnailIcon>
            <PlayIcon className="size-2 md:size-1.5" weight="fill" />
          </VignetteThumbnailIcon>
        </VignetteThumbnailHeader>
        <VignetteThumbnailSummary>{vignette.summary}</VignetteThumbnailSummary>
      </VignetteThumbnailDetails>
      <CaretRightIcon
        size={16}
        weight="bold"
        aria-hidden="true"
        className="ml-auto shrink-0 md:hidden"
      />
    </VignetteThumbnailButton>
  );
}
