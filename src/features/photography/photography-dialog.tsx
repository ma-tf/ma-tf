import type { Photograph } from "@features/photography/photograph";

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
import { useSfxOnChange } from "@hooks/use-sfx-on-change";
import { holdPointerParallax } from "@lib/parallax";
import { XIcon } from "@phosphor-icons/react";
import { useEffect } from "react";

export function PhotographyDialog({
  photograph: { title, camera, film, src },
  open,
  opening,
  finalFocus,
  onClose,
}: {
  photograph: Photograph;
  open: boolean;
  opening: number;
  finalFocus: DialogPrimitive.Popup.Props["finalFocus"];
  onClose: () => void;
}) {
  useSfxOnChange(open);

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
        onClick={(event) => {
          if ((event.target as Element).closest("[data-slot=dialog-header], button")) return;
          onClose();
        }}
      >
        <div className="flex items-start justify-between gap-4 p-4 md:px-12 md:pt-6">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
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
        <div data-photography-stage="" className="relative min-h-0 flex-1">
          <BracketAperture key={opening} src={src} alt={title} active={open} />
        </div>
      </DialogPrimitive.Popup>
    </DialogPortal>
  );
}
