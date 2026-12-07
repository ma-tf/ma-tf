import { CDN_BASE } from "@lib/cdn";
import { cn } from "cn";
import { useEffect, useId, useState } from "react";

const GRACE_MS = 800;
const PLATE = `${CDN_BASE}/misc/mobiletopchrome.png`;
const PLATE_SCALE = 44 / 32;
const WIDTH = 84;
const HEIGHT = 44;
const CHAMFER = 7;
const SEAM = 20;
const BASELINE = HEIGHT - 8.5;
const SHAPE = `M0 0 H${WIDTH} V${HEIGHT - CHAMFER} L${WIDTH - CHAMFER} ${HEIGHT} H${CHAMFER} L0 ${HEIGHT - CHAMFER} Z`;
const OUTLINE = `M0.5 0 V${HEIGHT - CHAMFER} L${CHAMFER} ${HEIGHT - 0.5} H${WIDTH - CHAMFER} L${WIDTH - 0.5} ${HEIGHT - CHAMFER} V0`;
const LIP = `M1.5 0 V${HEIGHT - CHAMFER - 0.5} L${CHAMFER + 0.5} ${HEIGHT - 1.5}`;
const TRIANGLE = `M15.5 ${BASELINE - 8} L22.5 ${BASELINE - 4} L15.5 ${BASELINE} Z`;
const SCREWS = [7.5, WIDTH - 7.5];

function Stamp() {
  return (
    <>
      <path d={TRIANGLE} />
      <text
        x={28}
        y={BASELINE}
        fontSize={11}
        fontWeight={800}
        letterSpacing={1.4}
        className="font-sans"
      >
        PLAY
      </text>
    </>
  );
}

export function PlayTab({ refused, onPlay }: { refused: boolean; onPlay: () => void }) {
  const clipId = `play-tab-${useId().replaceAll(/[^a-zA-Z0-9]/g, "")}`;
  const [held, setHeld] = useState(false);
  const out = refused && held;

  useEffect(() => {
    setHeld(false);
    if (!refused) return;
    const timer = window.setTimeout(() => setHeld(true), GRACE_MS);
    return () => window.clearTimeout(timer);
  }, [refused]);

  return (
    <button
      type="button"
      onClick={onPlay}
      inert={!out}
      aria-hidden={out ? undefined : true}
      aria-label="Play music"
      data-play-tab={out ? "out" : "in"}
      data-sfx="hover"
      data-sfx-enter="hover"
      className={cn(
        "group absolute top-5.5 left-1 -z-2 h-11 w-21 cursor-pointer drop-shadow-chrome transition-transform duration-150 ease-out focus-visible:outline-none motion-reduce:transition-none md:top-1 md:left-0.5",
        out ? "translate-y-0" : "pointer-events-none -translate-y-9 md:-translate-y-7",
      )}
    >
      <svg
        width={WIDTH}
        height={HEIGHT}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        aria-hidden="true"
        className="block"
      >
        <defs>
          <clipPath id={clipId}>
            <path d={SHAPE} />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clipId})`}>
          <image
            href={PLATE}
            x={-280 * PLATE_SCALE}
            y={-5 * PLATE_SCALE}
            width={868 * PLATE_SCALE}
            height={56 * PLATE_SCALE}
          />
          <rect
            width={WIDTH}
            height={HEIGHT}
            className="fill-white/0 transition-colors duration-150 group-hover:fill-white/25 group-focus-visible:fill-white/25"
          />
          <rect y={SEAM} width={WIDTH} height={1} className="fill-steel-950/35" />
          <rect y={SEAM + 1} width={WIDTH} height={1} className="fill-white/45" />
        </g>
        <path d={LIP} fill="none" strokeWidth={1} className="stroke-white/50" />
        <path d={OUTLINE} fill="none" strokeWidth={1} className="stroke-steel-950/60" />
        {SCREWS.map((cx) => (
          <g key={cx}>
            <circle cx={cx} cy={BASELINE - 3.5} r={2.2} className="fill-white/50" />
            <circle cx={cx} cy={BASELINE - 4} r={2.2} className="fill-steel-900/70" />
            <path
              d={`M${cx - 1.4} ${BASELINE - 4} H${cx + 1.4}`}
              strokeWidth={0.8}
              className="stroke-white/40"
            />
          </g>
        ))}
        <g className="fill-white/65" transform="translate(0 0.8)">
          <Stamp />
        </g>
        <g className="fill-steel-950/75 transition-colors duration-150 group-hover:fill-steel-950">
          <Stamp />
        </g>
      </svg>
    </button>
  );
}
