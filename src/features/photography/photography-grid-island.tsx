import { Dialog, DialogTrigger } from "@components/ui/dialog";
import { Skeleton } from "@components/ui/skeleton";
import { orderPhotographs, type Photograph } from "@features/photography/photograph";
import { PhotographyDialog } from "@features/photography/photography-dialog";
import { cn } from "cn";
import { useMemo, useRef, useState } from "react";

type Orientation = "portrait" | "square";

const COLUMNS: { column: number; orientation: Orientation }[] = [
  { column: 1, orientation: "square" },
  { column: 2, orientation: "portrait" },
  { column: 3, orientation: "square" },
];

const STAGGERS = [
  "md:animation-stagger-0",
  "md:animation-stagger-100",
  "md:animation-stagger-200",
  "md:animation-stagger-300",
  "md:animation-stagger-400",
  "md:animation-stagger-500",
  "md:animation-stagger-600",
  "md:animation-stagger-700",
  "md:animation-stagger-800",
];

const MOBILE_STAGGERS = [
  "animation-stagger-0",
  "animation-stagger-50",
  "animation-stagger-100",
  "animation-stagger-150",
];

function Thumbnail({ photograph: { thumbSrc, title } }: { photograph: Photograph }) {
  const [loaded, setLoaded] = useState(false);

  return (
    <>
      {!loaded && <Skeleton aria-hidden="true" className="absolute inset-0" />}
      <img
        src={thumbSrc}
        alt={title}
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
        className="relative size-full cursor-pointer object-cover transition-transform duration-150 hover:scale-110"
      />
    </>
  );
}

export function PhotographyGridIsland({ photographs }: { photographs: readonly Photograph[] }) {
  const ordered = useMemo(() => orderPhotographs(photographs), [photographs]);
  const [open, setOpen] = useState(false);
  const [opening, setOpening] = useState(0);
  const [position, setPosition] = useState(0);
  const triggers = useRef<(HTMLButtonElement | null)[]>([]);
  const shown = ordered[position];
  const neighbours = new Set(
    [-1, 1].flatMap((delta) => {
      const photograph = ordered[(position + delta + ordered.length) % ordered.length];
      return photograph && photograph !== shown ? [photograph.src] : [];
    }),
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) setOpening((count) => count + 1);
        setOpen(nextOpen);
      }}
      onOpenChangeComplete={(nextOpen) => {
        if (!nextOpen) triggers.current[position]?.scrollIntoView({ block: "nearest" });
      }}
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {COLUMNS.map(({ column, orientation }) => (
          <div key={column} className="grid grid-cols-1 gap-4">
            {ordered
              .map((photograph, index) => ({ photograph, index }))
              .filter(({ photograph }) => photograph.column === column)
              .map(({ photograph, index }, row) => (
                <div
                  key={photograph.src}
                  data-fold=""
                  className={cn(
                    orientation === "portrait" ? "md:row-span-3" : "md:row-span-2",
                    "grid animate-fade-in animation-delay-1500 md:animation-delay-900",
                    MOBILE_STAGGERS[Math.min(row, MOBILE_STAGGERS.length - 1)],
                    STAGGERS[Math.min(row * 4 + column - 1, STAGGERS.length - 1)],
                  )}
                >
                  <div
                    className={cn(
                      "grid overflow-clip",
                      orientation === "portrait" ? "aspect-auto" : "aspect-square",
                    )}
                  >
                    <DialogTrigger
                      ref={(element) => {
                        triggers.current[index] = element;
                      }}
                      onClick={() => setPosition(index)}
                      render={<button className="relative size-full" />}
                    >
                      <Thumbnail photograph={photograph} />
                    </DialogTrigger>
                  </div>
                </div>
              ))}
          </div>
        ))}
      </div>
      {open && [...neighbours].map((src) => <link key={src} rel="preload" as="image" href={src} />)}
      {shown && (
        <PhotographyDialog
          photograph={shown}
          position={position}
          count={ordered.length}
          onStep={(delta) =>
            setPosition((current) => (current + delta + ordered.length) % ordered.length)
          }
          open={open}
          opening={opening}
          finalFocus={() => triggers.current[position] ?? true}
          onClose={() => setOpen(false)}
        />
      )}
    </Dialog>
  );
}
