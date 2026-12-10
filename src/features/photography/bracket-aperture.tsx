import type { ComponentProps, CSSProperties, SyntheticEvent } from "react";

import {
  bracketApertureFrame,
  type BracketAperturePhase,
  bracketAperturePhase,
  fitBracketAperture,
  type Rect,
  type Size,
} from "@features/photography/bracket-aperture-layout";
import { useReducedMotion } from "@hooks/use-reduced-motion";
import { startPointerParallax } from "@lib/parallax";
import { cn } from "cn";
import { domAnimation, LazyMotion, m } from "motion/react";
import { useEffect, useState } from "react";

type Ease = [number, number, number, number];
type Measured = { src: string; size: Size };

const SETTLE_EASE: Ease = [0.19, 1, 0.22, 1];
const WIPE_EASE: Ease = [0.45, 0, 0.2, 1];
const ARM = 22;
const TRAVEL = 36;
const BRACKET_DURATION = 0.576;
const BRACKET_FADE = 0.1;
const APERTURE_DURATION = 0.672;
const STEP_CROSSFADE = { duration: 0.15 };
const GLIDE = { duration: 0.15, ease: SETTLE_EASE };
const SLIT = "inset(49.5% 50% 49.5% 50%)";
const OPEN = { clipPath: [SLIT, "inset(49.5% 0% 49.5% 0%)", "inset(0% 0% 0% 0%)"] };
const INSTANT = { duration: 0 };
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
  { d: `M0 ${ARM} V0 H${ARM}`, x: -1, y: -1 },
  { d: `M${-ARM} 0 H0 V${ARM}`, x: 1, y: -1 },
  { d: `M0 ${-ARM} V0 H${-ARM}`, x: 1, y: 1 },
  { d: `M${ARM} 0 H0 V${-ARM}`, x: -1, y: 1 },
];

function BracketApertureFrame({
  rect,
  from,
  still,
}: {
  rect: Rect;
  from: Rect | null;
  still: boolean;
}) {
  const slide = { duration: BRACKET_DURATION, ease: SETTLE_EASE };
  const offset = from && {
    left: from.left - rect.left,
    top: from.top - rect.top,
    right: rect.left + rect.width - from.left - from.width,
    bottom: rect.top + rect.height - from.top - from.height,
  };
  return (
    <Placed
      rect={rect}
      data-bracket-aperture-frame=""
      data-parallax={FRAME_DEPTH}
      className="pointer-events-none text-ember-400"
    >
      <m.div
        key={from ? "glide" : "rest"}
        className="absolute"
        initial={offset ?? false}
        animate={{ left: 0, top: 0, right: 0, bottom: 0 }}
        transition={GLIDE}
      >
        <svg aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
          {CORNERS.map((corner) => (
            <svg
              key={`${corner.x}${corner.y}`}
              x={corner.x > 0 ? "100%" : 0}
              y={corner.y > 0 ? "100%" : 0}
              overflow="visible"
            >
              <m.path
                d={corner.d}
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                initial={
                  still
                    ? { x: 0, y: 0, opacity: 1 }
                    : { x: corner.x * TRAVEL, y: corner.y * TRAVEL, opacity: 0 }
                }
                animate={{ x: 0, y: 0, opacity: 1 }}
                transition={
                  still ? INSTANT : { x: slide, y: slide, opacity: { duration: BRACKET_FADE } }
                }
              />
            </svg>
          ))}
        </svg>
      </m.div>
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

export function BracketAperture({
  src,
  alt,
  active,
}: {
  src: string;
  alt: string;
  active: boolean;
}) {
  const reduced = useReducedMotion();
  const [stage, setStage] = useState<Size | null>(null);
  const [measured, setMeasured] = useState<Measured | null>(null);
  const [leaving, setLeaving] = useState<Measured | null>(null);
  const [renderedSrc, setRenderedSrc] = useState(src);
  const [failed, setFailed] = useState(false);
  const [opened, setOpened] = useState(false);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);

  if (renderedSrc !== src) {
    setRenderedSrc(src);
    setFailed(false);
    setOpened(true);
    setLeaving(measured?.src === renderedSrc && !failed ? measured : null);
  }

  const incomingFit =
    stage && measured?.src === src ? fitBracketAperture(stage, measured.size) : null;
  const leavingFit = stage && leaving ? fitBracketAperture(stage, leaving.size) : null;
  const imageRect = incomingFit ?? leavingFit;
  const phase = bracketAperturePhase({ failed, fitted: imageRect !== null, opened, reduced });
  const frameRect = imageRect && !failed ? bracketApertureFrame(imageRect) : null;
  const isWhole = phase === "whole";

  if (leaving && incomingFit && reduced) setLeaving(null);

  const imageEvents = {
    onLoad: (event: SyntheticEvent<HTMLImageElement>) =>
      setMeasured({
        src,
        size: {
          width: event.currentTarget.naturalWidth,
          height: event.currentTarget.naturalHeight,
        },
      }),
    onError: () => setFailed(true),
  };

  useEffect(() => {
    if (!root) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setStage({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, [root]);

  useEffect(() => {
    if (!root || !isWhole || !active) return;
    return startPointerParallax(root);
  }, [root, isWhole, active]);

  return (
    <LazyMotion features={domAnimation} strict>
      <div ref={setRoot} data-bracket-aperture="" data-phase={phase} className="absolute inset-0">
        <BracketApertureStatus phase={phase} alt={alt} />
        {frameRect && (
          <BracketApertureFrame
            rect={frameRect}
            from={incomingFit && leavingFit && !reduced ? bracketApertureFrame(leavingFit) : null}
            still={reduced || isWhole}
          />
        )}
        {!failed && (
          <Placed
            rect={imageRect}
            data-bracket-aperture-image=""
            data-parallax={IMAGE_DEPTH}
            onClick={(event) => event.stopPropagation()}
          >
            {isWhole ? (
              <m.img
                key={src}
                src={src}
                alt={incomingFit ? alt : ""}
                aria-hidden={incomingFit ? undefined : true}
                className="absolute inset-0 size-full object-cover"
                {...(reduced
                  ? { style: { opacity: incomingFit ? 1 : 0 } }
                  : {
                      initial: leaving ? { opacity: 0 } : false,
                      animate: { opacity: incomingFit ? 1 : 0 },
                      transition: STEP_CROSSFADE,
                    })}
                {...imageEvents}
              />
            ) : (
              <m.img
                src={src}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 size-full object-cover"
                initial={{ clipPath: SLIT }}
                {...(incomingFit && { animate: OPEN })}
                transition={{ duration: APERTURE_DURATION, times: [0, 0.4, 1], ease: WIPE_EASE }}
                onAnimationComplete={() => setOpened(true)}
                {...imageEvents}
              />
            )}
            {leaving && leavingFit && imageRect && (
              <Placed
                rect={{
                  ...leavingFit,
                  left: leavingFit.left - imageRect.left,
                  top: leavingFit.top - imageRect.top,
                }}
                data-bracket-aperture-leaving=""
                aria-hidden="true"
              >
                <m.img
                  key={leaving.src}
                  src={leaving.src}
                  alt=""
                  className="size-full object-cover"
                  initial={false}
                  animate={{ opacity: incomingFit ? 0 : 1 }}
                  transition={STEP_CROSSFADE}
                  onAnimationComplete={(definition: { opacity?: number }) => {
                    if (definition.opacity === 0) setLeaving(null);
                  }}
                />
              </Placed>
            )}
          </Placed>
        )}
      </div>
    </LazyMotion>
  );
}
