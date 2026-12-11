import { homeFragmentCopy } from "@features/home/home-fragments";
import { cn } from "cn";

const cutLineCopy = homeFragmentCopy.filter(
  (fragment, index, all) => all.findIndex(({ topic }) => topic === fragment.topic) === index,
);

// Neighbours alternate half, text, direction and offset, so two halves never line up into a
// readable word.
const cutLineBands = [
  {
    edge: "top",
    className: "top-1/14",
    trackClassName:
      "cut-line-top animate-cut-line-drift-55 text-3xl font-semibold tracking-tighter text-muted-foreground/20 md:text-5xl",
  },
  {
    edge: "bottom",
    className: "top-2/9 -translate-x-1/3",
    trackClassName:
      "cut-line-bottom animate-cut-line-drift-85 direction-reverse text-5xl font-medium tracking-tighter text-muted-foreground/15 md:text-7xl",
  },
  {
    edge: "top",
    className: "top-3/7 -translate-x-1/5",
    trackClassName:
      "cut-line-top animate-cut-line-drift-40 text-2xl font-bold tracking-tighter text-muted-foreground/25 md:text-4xl",
  },
  {
    edge: "bottom",
    className: "top-4/5 -translate-x-1/2",
    trackClassName:
      "cut-line-bottom animate-cut-line-drift-70 direction-reverse text-4xl font-light tracking-tighter text-muted-foreground/20 md:text-6xl",
  },
] as const;

export function HomeCutLines() {
  // Parked with `hidden` until the design settles.
  return (
    <div
      aria-hidden="true"
      data-cut-lines
      data-parallax={6}
      className="pointer-events-none absolute inset-0 -z-5 hidden overflow-clip transition-opacity duration-150 ease-out motion-reduce:transition-none"
    >
      {cutLineBands.map((band, index) => {
        const text = cutLineCopy[index]?.text ?? "";
        return (
          <div key={text} className={cn("absolute left-0 whitespace-nowrap", band.className)}>
            <p
              data-cut-line={band.edge}
              className={cn("w-max font-heading uppercase", band.trackClassName)}
            >
              <span className="pe-16">{text}</span>
              <span className="pe-16">{text}</span>
            </p>
          </div>
        );
      })}
    </div>
  );
}
