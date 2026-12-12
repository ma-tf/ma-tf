import type { Photograph, StepDelta } from "@features/photography/photograph";

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { Button } from "@components/ui/button";
import {
  DialogClose,
  DialogDescription,
  DialogHeader,
  DialogPortal,
  DialogTitle,
} from "@components/ui/dialog";
import { BracketAperture } from "@features/photography/bracket-aperture";
import { useSwipeStep } from "@features/photography/use-swipe-step";
import { holdPointerParallax } from "@lib/parallax";
import { CaretLeftIcon, CaretRightIcon, XIcon } from "@phosphor-icons/react";
import { useEffect } from "react";

const STEP_KEYS: Partial<Record<string, StepDelta>> = { ArrowLeft: -1, ArrowRight: 1 };

export function PhotographyDialog({
  photograph: { title, camera, film, src },
  neighbours,
  place: { position, count },
  onStep,
  open,
  openCount,
  finalFocus,
  onClose,
}: {
  photograph: Photograph;
  neighbours?: { previous: string; next: string } | undefined;
  place: { position: number; count: number };
  onStep: (delta: StepDelta) => void;
  open: boolean;
  openCount: number;
  finalFocus: DialogPrimitive.Popup.Props["finalFocus"];
  onClose: () => void;
}) {
  const swipe = useSwipeStep(onStep);

  useEffect(() => {
    if (!open) return;
    return holdPointerParallax();
  }, [open]);

  return (
    <DialogPortal>
      <DialogPrimitive.Backdrop className="dark fixed inset-0 z-50 bg-background/95 animation-duration-100 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        finalFocus={finalFocus}
        className="dark fixed inset-0 z-50 flex flex-col text-sm text-foreground outline-none data-closed:animate-out data-closed:animation-duration-100 data-closed:fade-out-0"
        {...swipe.content}
        onClick={(event) => {
          if ((event.target as Element).closest("[data-slot=dialog-header], button")) return;
          onClose();
        }}
        onKeyDown={(event) => {
          const delta = STEP_KEYS[event.key];
          if (!delta) return;
          event.preventDefault();
          swipe.step(delta);
        }}
      >
        <div className="flex items-start justify-between gap-4 p-4 md:px-12 md:pt-6">
          <DialogHeader>
            <div aria-live="polite" aria-atomic="true" className="flex items-baseline gap-3">
              <DialogTitle>{title}</DialogTitle>
              <p data-photography-counter="" className="text-muted-foreground tabular-nums">
                {position + 1} / {count}
              </p>
            </div>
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
        <div
          data-photography-stage=""
          className="relative min-h-0 flex-1 touch-pan-y touch-pinch-zoom data-zoomed:touch-auto"
          {...swipe.stage}
        >
          <BracketAperture
            key={openCount}
            src={src}
            alt={title}
            active={open}
            drag={swipe.drag}
            neighbours={neighbours}
          />
          <div className="absolute top-1/2 left-2 flex -translate-y-1/2 md:left-6">
            <Button variant="ghost" size="icon" onClick={() => swipe.step(-1)}>
              <CaretLeftIcon />
              <span className="sr-only">Previous photograph</span>
            </Button>
          </div>
          <div className="absolute top-1/2 right-2 flex -translate-y-1/2 md:right-6">
            <Button variant="ghost" size="icon" onClick={() => swipe.step(1)}>
              <CaretRightIcon />
              <span className="sr-only">Next photograph</span>
            </Button>
          </div>
        </div>
      </DialogPrimitive.Popup>
    </DialogPortal>
  );
}
