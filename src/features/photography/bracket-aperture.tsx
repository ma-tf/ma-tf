import type { ComponentProps, CSSProperties } from "react";

import {
  bracketApertureFrame,
  fitBracketAperture,
  type Rect,
  type Size,
} from "@features/photography/bracket-aperture-layout";
import { useReducedMotion } from "@hooks/use-reduced-motion";
import { startPointerParallax } from "@lib/parallax";
import { cn } from "cn";
import { motion } from "motion/react";
import { useEffect, useState } from "react";

type Ease = [number, number, number, number];
type BracketAperturePhase = "loading" | "failed" | "revealing" | "whole";

const SETTLE_EASE: Ease = [0.19, 1, 0.22, 1];
const WIPE_EASE: Ease = [0.45, 0, 0.2, 1];
const ARM = 22;
const TRAVEL = 36;
const BRACKET_DURATION = 0.576;
const BRACKET_FADE = 0.1;
const APERTURE_DURATION = 0.672;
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
        <motion.path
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
  const [natural, setNatural] = useState<Size | null>(null);
  const [failed, setFailed] = useState(false);
  const [opened, setOpened] = useState(false);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);

  const image = stage && natural ? fitBracketAperture(stage, natural) : null;
  const phase: BracketAperturePhase = failed
    ? "failed"
    : !image
      ? "loading"
      : opened || reduced
        ? "whole"
        : "revealing";
  const frame = image && !failed ? bracketApertureFrame(image) : null;
  const whole = phase === "whole";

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
    <div ref={setRoot} data-bracket-aperture="" data-phase={phase} className="absolute inset-0">
      {phase === "failed" && (
        <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-muted-foreground">
          {alt} could not be loaded.
        </p>
      )}
      {phase === "loading" && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="size-8 animate-spin rounded-full border-2 border-muted border-t-foreground" />
        </div>
      )}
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
          rect={image}
          data-bracket-aperture-image=""
          data-parallax={IMAGE_DEPTH}
          onClick={(event) => event.stopPropagation()}
        >
          {whole ? (
            <img src={src} alt={alt} className="size-full object-cover" />
          ) : (
            <motion.img
              src={src}
              alt=""
              aria-hidden="true"
              className="absolute inset-0 size-full object-cover"
              initial={{ clipPath: SLIT }}
              {...(image && { animate: OPEN })}
              transition={{ duration: APERTURE_DURATION, times: [0, 0.4, 1], ease: WIPE_EASE }}
              onLoad={(event) =>
                setNatural({
                  width: event.currentTarget.naturalWidth,
                  height: event.currentTarget.naturalHeight,
                })
              }
              onError={() => setFailed(true)}
              onAnimationComplete={() => setOpened(true)}
            />
          )}
        </Placed>
      )}
    </div>
  );
}
