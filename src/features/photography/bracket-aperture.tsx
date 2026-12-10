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

function BracketApertureFrame({
  width,
  height,
  reduced,
}: {
  width: number;
  height: number;
  reduced: boolean;
}) {
  const arms = [
    { d: `M0 ${ARM} V0 H${ARM}`, x: -1, y: -1 },
    { d: `M${width - ARM} 0 H${width} V${ARM}`, x: 1, y: -1 },
    { d: `M${width} ${height - ARM} V${height} H${width - ARM}`, x: 1, y: 1 },
    { d: `M${ARM} ${height} H0 V${height - ARM}`, x: -1, y: 1 },
  ];
  const slide = { duration: BRACKET_DURATION, ease: SETTLE_EASE };
  return (
    <svg
      aria-hidden="true"
      className="absolute inset-0 size-full overflow-visible"
      viewBox={`0 0 ${width} ${height}`}
    >
      {arms.map((arm) => (
        <m.path
          key={`${arm.x}${arm.y}`}
          d={arm.d}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          initial={
            reduced
              ? { x: 0, y: 0, opacity: 1 }
              : { x: arm.x * TRAVEL, y: arm.y * TRAVEL, opacity: 0 }
          }
          animate={{ x: 0, y: 0, opacity: 1 }}
          transition={
            reduced ? INSTANT : { x: slide, y: slide, opacity: { duration: BRACKET_FADE } }
          }
        />
      ))}
    </svg>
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
  const [current, setCurrent] = useState(src);
  const [failed, setFailed] = useState(false);
  const [opened, setOpened] = useState(false);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);

  if (current !== src) {
    setCurrent(src);
    setFailed(false);
    if (measured?.src === current && !failed) {
      setLeaving(measured);
      setOpened(true);
    }
  }

  const natural = measured?.src === src ? measured.size : null;
  const image = stage && natural ? fitBracketAperture(stage, natural) : null;
  const outgoing = stage && leaving && !failed ? fitBracketAperture(stage, leaving.size) : null;
  const placed = image ?? outgoing;
  const phase = bracketAperturePhase({ failed, fitted: image !== null, opened, reduced });
  const frame = placed && !failed ? bracketApertureFrame(placed) : null;
  const whole = phase === "whole";

  const onLoad = (event: SyntheticEvent<HTMLImageElement>) =>
    setMeasured({
      src,
      size: { width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight },
    });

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
    if (!root || !whole || !active) return;
    return startPointerParallax(root);
  }, [root, whole, active]);

  return (
    <LazyMotion features={domAnimation} strict>
      <div ref={setRoot} data-bracket-aperture="" data-phase={phase} className="absolute inset-0">
        <BracketApertureStatus phase={phase} alt={alt} />
        {frame && (
          <Placed
            rect={frame}
            data-bracket-aperture-frame=""
            data-parallax={FRAME_DEPTH}
            className="pointer-events-none text-ember-400"
          >
            <BracketApertureFrame width={frame.width} height={frame.height} reduced={reduced} />
          </Placed>
        )}
        {!failed && (
          <Placed
            rect={placed}
            data-bracket-aperture-image=""
            data-parallax={IMAGE_DEPTH}
            onClick={(event) => event.stopPropagation()}
          >
            {whole ? (
              <m.img
                key={src}
                src={src}
                alt={image ? alt : ""}
                aria-hidden={image ? undefined : true}
                className="absolute inset-0 size-full object-cover"
                {...(reduced
                  ? { style: { opacity: image ? 1 : 0 } }
                  : {
                      initial: leaving ? { opacity: 0 } : false,
                      animate: { opacity: image ? 1 : 0 },
                      transition: STEP_CROSSFADE,
                    })}
                onLoad={onLoad}
                onError={() => setFailed(true)}
              />
            ) : (
              <m.img
                src={src}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 size-full object-cover"
                initial={{ clipPath: SLIT }}
                {...(image && { animate: OPEN })}
                transition={{ duration: APERTURE_DURATION, times: [0, 0.4, 1], ease: WIPE_EASE }}
                onLoad={onLoad}
                onError={() => setFailed(true)}
                onAnimationComplete={() => setOpened(true)}
              />
            )}
            {leaving && outgoing && placed && !(image && reduced) && (
              <Placed
                rect={{
                  ...outgoing,
                  left: outgoing.left - placed.left,
                  top: outgoing.top - placed.top,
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
                  animate={{ opacity: image ? 0 : 1 }}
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
