import type { Size } from "@features/photography/bracket-aperture-layout";
import type { ReactNode } from "react";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import {
  BRACKET_APERTURE_IMAGE_SELECTOR,
  BracketAperture,
} from "@features/photography/bracket-aperture";
import { usePhotographyColumnItem } from "@features/photography/photography-column-item-context";
import { useSfxOnChange } from "@hooks/use-sfx-on-change";
import { holdPointerParallax } from "@lib/parallax";
import { XIcon } from "@phosphor-icons/react";
import { Button } from "@ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogHeader,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from "@ui/dialog";
import { Skeleton } from "@ui/skeleton";
import { cn } from "cn";
import { useEffect, useState } from "react";

function Thumbnail() {
  const {
    photo: { thumbSrc, alt },
  } = usePhotographyColumnItem();
  const [loaded, setLoaded] = useState(false);

  return (
    <>
      {!loaded && <Skeleton aria-hidden="true" className="absolute inset-0" />}
      <img
        src={thumbSrc}
        alt={alt}
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
        className="relative size-full cursor-pointer object-cover transition-transform duration-150 hover:scale-110"
      />
    </>
  );
}

export function PhotographyDialog({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState<Size | null>(null);
  const [opening, setOpening] = useState(0);
  useSfxOnChange(open);
  const {
    orientation,
    photo: { src, alt, camera, film },
  } = usePhotographyColumnItem();

  useEffect(() => {
    if (!open) return;
    return holdPointerParallax();
  }, [open]);

  useEffect(() => {
    if (!stage) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setStageSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [stage, opening]);

  return (
    <div
      className={cn(
        "grid overflow-clip",
        orientation === "portrait" ? "aspect-auto" : "aspect-square",
        className,
      )}
    >
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (nextOpen) {
            setStageSize(null);
            setOpening((count) => count + 1);
          }
          setOpen(nextOpen);
        }}
      >
        <DialogTrigger render={<button className="relative size-full" />}>
          <Thumbnail />
        </DialogTrigger>
        <DialogPortal>
          <DialogPrimitive.Backdrop className="dark fixed inset-0 z-50 bg-background/95 duration-100 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
          <DialogPrimitive.Popup
            data-slot="dialog-content"
            className="dark fixed inset-0 z-50 flex flex-col text-sm text-foreground outline-none data-closed:animate-out data-closed:duration-100 data-closed:fade-out-0"
            onClick={(event) => {
              const target = event.target as Element;
              if (
                target.closest(
                  `${BRACKET_APERTURE_IMAGE_SELECTOR}, [data-slot=dialog-header], button`,
                )
              )
                return;
              setOpen(false);
            }}
          >
            <div className="flex items-start justify-between gap-4 p-4 md:px-12 md:pt-6">
              <DialogHeader>
                <DialogTitle>{children}</DialogTitle>
                <DialogDescription>
                  Shot by the{" "}
                  <span className="text-ember-600 dark:text-ember-400">
                    {camera} {film ? ` on ${film}` : null}
                  </span>
                </DialogDescription>
              </DialogHeader>
              <DialogClose
                render={
                  <Button variant="ghost" size="icon-sm">
                    <XIcon />
                    <span className="sr-only">Close</span>
                  </Button>
                }
              />
            </div>
            <div ref={setStage} data-photography-stage="" className="relative min-h-0 flex-1">
              <BracketAperture key={opening} src={src} alt={alt} stage={stageSize} active={open} />
            </div>
          </DialogPrimitive.Popup>
        </DialogPortal>
      </Dialog>
    </div>
  );
}
