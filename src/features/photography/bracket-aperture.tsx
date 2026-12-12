import type { ComponentProps, CSSProperties, SyntheticEvent } from "react";

import {
  bracketApertureFrame,
  type BracketAperturePhase,
  bracketAperturePhase,
  fitBracketAperture,
  placeBracketApertureNeighbour,
  type Rect,
  type Size,
} from "@features/photography/bracket-aperture-layout";
import { SWIPE_REST, type SwipeDrag } from "@features/photography/use-swipe-step";
import { useReducedMotion } from "@hooks/use-reduced-motion";
import { startPointerParallax } from "@lib/parallax";
import { cn } from "cn";
import { domAnimation, LazyMotion, m } from "motion/react";
import { useEffect, useState } from "react";

type Ease = [number, number, number, number];
type Measured = { src: string; size: Size };
type Leaving = Measured & { carry: number; peek: Measured | null };
type Side = -1 | 1;
type Neighbours = { previous: string; next: string };

const SETTLE_EASE: Ease = [0.19, 1, 0.22, 1];
const WIPE_EASE: Ease = [0.45, 0, 0.2, 1];
const ARM = 22;
const TRAVEL = 36;
const BRACKET_DURATION = 0.576;
const BRACKET_FADE = 0.1;
// The photograph must be whole within 700ms of loading (held by a test); compressed further,
// the slit reads as a flash.
const APERTURE_DURATION = 0.672;
const STEP_CROSSFADE = { duration: 0.15 };
const GLIDE = { duration: 0.15, ease: SETTLE_EASE };
const SPRING_BACK = { type: "spring", bounce: 0, visualDuration: 0.3 } as const;
const CARRY_DISTANCE = 96;
const SLIT = "inset(49.5% 50% 49.5% 50%)";
const OPEN = { clipPath: [SLIT, "inset(49.5% 0% 49.5% 0%)", "inset(0% 0% 0% 0%)"] };
const INSTANT = { duration: 0 };
// Keeps the gap between frame and photograph within 6 to 14px as they drift.
const FRAME_DEPTH = 20;
const IMAGE_DEPTH = 10;

function Placed({ rect, className, ...props }: ComponentProps<"div"> & { rect: Rect | null }) {
  return (
    <div
      className={cn(
        "absolute top-(--top) left-(--left) h-(--height) w-(--width)",
        !rect && "invisible",
        className,
      )}
      style={
        rect
          ? ({
              "--left": `${rect.left}px`,
              "--top": `${rect.top}px`,
              "--width": `${rect.width}px`,
              "--height": `${rect.height}px`,
            } as CSSProperties)
          : undefined
      }
      {...props}
    />
  );
}

const CORNERS = [
  { name: "top-left", d: `M0 ${ARM} V0 H${ARM}`, x: -1, y: -1, className: "top-0 left-0" },
  { name: "top-right", d: `M${-ARM} 0 H0 V${ARM}`, x: 1, y: -1, className: "top-0 left-full" },
  {
    name: "bottom-right",
    d: `M0 ${-ARM} V0 H${-ARM}`,
    x: 1,
    y: 1,
    className: "top-full left-full",
  },
  { name: "bottom-left", d: `M${ARM} 0 H0 V${-ARM}`, x: -1, y: 1, className: "top-full left-0" },
];

type Corner = (typeof CORNERS)[number];

function cornerPoint(rect: Rect, corner: Corner) {
  return {
    x: rect.left + (corner.x > 0 ? rect.width : 0),
    y: rect.top + (corner.y > 0 ? rect.height : 0),
  };
}

function BracketApertureFrame({
  rect,
  from,
  inPlace,
}: {
  rect: Rect;
  from: Rect | null;
  inPlace: boolean;
}) {
  const slide = { duration: BRACKET_DURATION, ease: SETTLE_EASE };
  return (
    <Placed
      rect={rect}
      data-bracket-aperture-frame=""
      data-parallax={FRAME_DEPTH}
      className="pointer-events-none text-ember-400"
    >
      {CORNERS.map((corner) => (
        <m.div
          key={`${corner.name}-${from ? "glide" : "rest"}`}
          data-bracket-aperture-corner={corner.name}
          className={cn("absolute size-0", corner.className)}
          initial={
            from
              ? {
                  x: cornerPoint(from, corner).x - cornerPoint(rect, corner).x,
                  y: cornerPoint(from, corner).y - cornerPoint(rect, corner).y,
                }
              : false
          }
          animate={{ x: 0, y: 0 }}
          transition={GLIDE}
        >
          <svg aria-hidden="true" className="absolute overflow-visible" width={1} height={1}>
            <m.path
              d={corner.d}
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              initial={
                inPlace
                  ? { x: 0, y: 0, opacity: 1 }
                  : { x: corner.x * TRAVEL, y: corner.y * TRAVEL, opacity: 0 }
              }
              animate={{ x: 0, y: 0, opacity: 1 }}
              transition={
                inPlace ? INSTANT : { x: slide, y: slide, opacity: { duration: BRACKET_FADE } }
              }
            />
          </svg>
        </m.div>
      ))}
    </Placed>
  );
}

function BracketApertureStatus({ phase, alt }: { phase: BracketAperturePhase; alt: string }) {
  if (phase === "failed") {
    return (
      <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-muted-foreground">
        {alt} could not be loaded.
      </p>
    );
  }
  if (phase === "loading") {
    return (
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="size-8 animate-spin rounded-full border-2 border-muted border-t-foreground" />
      </div>
    );
  }
  return null;
}

function useStageSize(root: HTMLDivElement | null) {
  const [stage, setStage] = useState<Size | null>(null);
  useEffect(() => {
    if (!root) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setStage({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, [root]);
  return stage;
}

function sideOf(offset: number): Side | null {
  if (offset === 0) return null;
  return offset < 0 ? 1 : -1;
}

function useNeighbourSizes() {
  const [sizes, setSizes] = useState<ReadonlyMap<string, Size>>(new Map());
  return {
    sizes,
    measure: (src: string, event: SyntheticEvent<HTMLImageElement>) => {
      const { naturalWidth: width, naturalHeight: height } = event.currentTarget;
      setSizes((current) => new Map(current).set(src, { width, height }));
    },
  };
}

function usePeekSide(src: string, offset: number, following: boolean, springing: boolean) {
  const [held, setHeld] = useState<{ src: string; side: Side } | null>(null);
  const live = following ? sideOf(offset) : null;
  if (live && (held?.src !== src || held.side !== live)) setHeld({ src, side: live });
  const returning = springing && held?.src === src ? held.side : null;
  return { side: live ?? returning, settle: () => setHeld(null) };
}

function useStepHold(src: string, carry: number, peekSize: Size | undefined) {
  const [measured, setMeasured] = useState<Measured | null>(null);
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const [renderedSrc, setRenderedSrc] = useState(src);
  const [failed, setFailed] = useState(false);
  const [opened, setOpened] = useState(false);

  if (renderedSrc !== src) {
    setRenderedSrc(src);
    setFailed(false);
    setOpened(true);
    const carried = opened ? carry : 0;
    setLeaving(
      measured?.src === renderedSrc && !failed
        ? {
            ...measured,
            carry: carried,
            peek: carried !== 0 && peekSize ? { src, size: peekSize } : null,
          }
        : null,
    );
  }

  return {
    incoming: measured?.src === src ? measured : null,
    leaving,
    failed,
    opened,
    release: () => setLeaving(null),
    open: () => setOpened(true),
    fail: () => setFailed(true),
    measure: (event: SyntheticEvent<HTMLImageElement>) =>
      setMeasured({
        src,
        size: {
          width: event.currentTarget.naturalWidth,
          height: event.currentTarget.naturalHeight,
        },
      }),
  };
}

type PhotographProps = {
  src: string;
  onLoad: (event: SyntheticEvent<HTMLImageElement>) => void;
  onError: () => void;
};

function BracketApertureReveal({
  shown,
  onOpened,
  ...props
}: PhotographProps & { shown: boolean; onOpened: () => void }) {
  return (
    <m.img
      {...props}
      className="absolute inset-0 size-full object-cover"
      alt=""
      aria-hidden="true"
      initial={{ clipPath: SLIT }}
      {...(shown && { animate: OPEN })}
      transition={{ duration: APERTURE_DURATION, times: [0, 0.4, 1], ease: WIPE_EASE }}
      onAnimationComplete={onOpened}
    />
  );
}

function BracketApertureWhole({
  alt,
  shown,
  held,
  reduced,
  ...props
}: PhotographProps & { alt: string; shown: boolean; held: boolean; reduced: boolean }) {
  const opacity = shown ? 1 : 0;
  const fade = reduced
    ? { style: { opacity } }
    : { initial: held ? { opacity: 0 } : false, animate: { opacity }, transition: STEP_CROSSFADE };
  return (
    <m.img
      key={props.src}
      {...props}
      className="absolute inset-0 size-full object-cover"
      alt={shown ? alt : ""}
      aria-hidden={shown ? undefined : true}
      {...fade}
    />
  );
}

function BracketAperturePhotograph({
  whole,
  alt,
  held,
  reduced,
  onOpened,
  ...props
}: PhotographProps & {
  whole: boolean;
  alt: string;
  shown: boolean;
  held: boolean;
  reduced: boolean;
  onOpened: () => void;
}) {
  if (whole) return <BracketApertureWhole {...props} alt={alt} held={held} reduced={reduced} />;
  return <BracketApertureReveal {...props} onOpened={onOpened} />;
}

function BracketApertureNeighbour({
  src,
  rect,
  onLoad,
}: {
  src: string;
  rect: Rect | null;
  onLoad: (event: SyntheticEvent<HTMLImageElement>) => void;
}) {
  return (
    <Placed
      rect={rect}
      data-bracket-aperture-neighbour=""
      aria-hidden="true"
      className="pointer-events-none"
    >
      <img key={src} src={src} alt="" className="size-full object-cover" onLoad={onLoad} />
    </Placed>
  );
}

function BracketApertureLeaving({
  src,
  rect,
  within,
  carry,
  fading,
  onGone,
  kind = "",
}: {
  src: string;
  rect: Rect;
  within: Rect;
  carry: number;
  fading: boolean;
  onGone: () => void;
  kind?: "" | "neighbour";
}) {
  return (
    <Placed
      rect={{ ...rect, left: rect.left - within.left, top: rect.top - within.top }}
      data-bracket-aperture-leaving={kind}
      aria-hidden="true"
    >
      <m.div
        className="size-full"
        initial={false}
        animate={{ x: fading ? [carry, carry + Math.sign(carry) * CARRY_DISTANCE] : 0 }}
        transition={fading ? GLIDE : INSTANT}
      >
        <m.img
          key={src}
          src={src}
          alt=""
          className="size-full object-cover"
          initial={false}
          animate={{ opacity: fading ? 0 : 1 }}
          transition={STEP_CROSSFADE}
          onAnimationComplete={(definition: { opacity?: number }) => {
            if (definition.opacity === 0) onGone();
          }}
        />
      </m.div>
    </Placed>
  );
}

export function BracketAperture({
  src,
  alt,
  active,
  drag = SWIPE_REST,
  neighbours,
}: {
  src: string;
  alt: string;
  active: boolean;
  drag?: SwipeDrag;
  neighbours?: Neighbours | undefined;
}) {
  const reduced = useReducedMotion();
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const stage = useStageSize(root);
  const neighbourSizes = useNeighbourSizes();
  const stepping = drag.outcome === "step" && !reduced;
  const step = useStepHold(
    src,
    stepping ? drag.offset : 0,
    stepping && neighbours ? neighbourSizes.sizes.get(src) : undefined,
  );

  const fit = (photograph: Measured | null) =>
    stage && photograph ? fitBracketAperture(stage, photograph.size) : null;
  const incomingFit = fit(step.incoming);
  const leavingFit = fit(step.leaving);
  const imageRect = incomingFit ?? leavingFit;
  const phase = bracketAperturePhase({
    failed: step.failed,
    fitted: imageRect !== null,
    opened: step.opened,
    reduced,
  });
  const isWhole = phase === "whole";
  const gliding = incomingFit && leavingFit && !reduced;
  const following = drag.outcome === "follow" && isWhole && !reduced;
  const carry = step.leaving?.carry ?? 0;
  const held = step.leaving && !incomingFit ? carry : 0;
  const peek = usePeekSide(src, drag.offset, following, drag.outcome === "back");
  const peekSrc = peek.side && neighbours?.[peek.side > 0 ? "next" : "previous"];
  const peekSize = peekSrc ? neighbourSizes.sizes.get(peekSrc) : undefined;
  const neighbourRect = (side: Side | null, from: Rect | null, size: Size | undefined) =>
    stage && from && size && side
      ? placeBracketApertureNeighbour(stage, bracketApertureFrame(from), size, side)
      : null;
  const leavingPeekRect = neighbourRect(sideOf(carry), leavingFit, step.leaving?.peek?.size);

  if (step.leaving && incomingFit && (reduced || following)) step.release();

  useEffect(() => {
    if (!root || !isWhole || !active) return;
    // Started once whole, on wrappers rather than elements the reveal animates, so the two
    // transforms never collide.
    return startPointerParallax(root);
  }, [root, isWhole, active]);

  return (
    <LazyMotion features={domAnimation} strict>
      <div ref={setRoot} data-bracket-aperture="" data-phase={phase} className="absolute inset-0">
        <BracketApertureStatus phase={phase} alt={alt} />
        <m.div
          data-bracket-aperture-drag=""
          className="absolute inset-0"
          initial={false}
          animate={{ x: following ? drag.offset : held }}
          transition={drag.outcome === "back" ? SPRING_BACK : INSTANT}
          onAnimationComplete={(definition: { x?: number }) => {
            if (definition.x === 0) peek.settle();
          }}
        >
          {peekSrc && (
            <BracketApertureNeighbour
              src={peekSrc}
              rect={neighbourRect(peek.side, imageRect, peekSize)}
              onLoad={(event) => neighbourSizes.measure(peekSrc, event)}
            />
          )}
          {imageRect && !step.failed && (
            <BracketApertureFrame
              rect={bracketApertureFrame(imageRect)}
              from={
                gliding
                  ? bracketApertureFrame({ ...leavingFit, left: leavingFit.left + carry })
                  : null
              }
              inPlace={reduced || isWhole}
            />
          )}
          {!step.failed && (
            <Placed
              rect={imageRect}
              data-bracket-aperture-image=""
              data-parallax={IMAGE_DEPTH}
              onClick={(event) => event.stopPropagation()}
            >
              <BracketAperturePhotograph
                src={src}
                alt={alt}
                whole={isWhole}
                shown={incomingFit !== null}
                held={step.leaving !== null}
                reduced={reduced}
                onLoad={step.measure}
                onError={step.fail}
                onOpened={step.open}
              />
              {step.leaving && leavingFit && imageRect && (
                <BracketApertureLeaving
                  src={step.leaving.src}
                  rect={leavingFit}
                  within={imageRect}
                  carry={carry}
                  fading={incomingFit !== null}
                  onGone={step.release}
                />
              )}
              {step.leaving?.peek && leavingPeekRect && imageRect && (
                <BracketApertureLeaving
                  kind="neighbour"
                  src={step.leaving.peek.src}
                  rect={leavingPeekRect}
                  within={imageRect}
                  carry={carry}
                  fading={incomingFit !== null}
                  onGone={() => {}}
                />
              )}
            </Placed>
          )}
        </m.div>
      </div>
    </LazyMotion>
  );
}
