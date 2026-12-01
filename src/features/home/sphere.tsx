import type { ComponentProps } from "react";

import {
  SPHERE_START_ANGLE,
  VIEWBOX_SIZE,
  sphereStrokes,
} from "@features/home/runtime/sphere-geometry";
import { cva, type VariantProps } from "class-variance-authority";

const SPHERE_STROKE_ID_PREFIX = "sphere-stroke";
const SPHERE_ARRIVING_ID_PREFIX = "sphere-arriving-stroke";

const SPHERE_PATHS = sphereStrokes(SPHERE_START_ANGLE);

const sphereVariants = cva("block h-full w-full fill-none sphere-vector", {
  variants: {
    variant: {
      base: "stroke-border",
      spotlight: "stroke-foreground/10",
    },
  },
  defaultVariants: {
    variant: "base",
  },
});

function SphereStrokes({ spotlight, prefix }: { spotlight: boolean; prefix: string }) {
  return SPHERE_PATHS.map((_, i) =>
    spotlight ? <use key={i} href={`#${prefix}-${i}`} /> : <path key={i} id={`${prefix}-${i}`} />,
  );
}

function Sphere({
  variant,
  ...props
}: ComponentProps<"svg"> & VariantProps<typeof sphereVariants>) {
  return (
    <svg
      viewBox={`0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}`}
      preserveAspectRatio="xMidYMid slice"
      focusable="false"
      data-sphere-grid
      className={sphereVariants({ variant })}
      {...props}
    >
      <g data-sphere-leaving>
        <SphereStrokes spotlight={variant === "spotlight"} prefix={SPHERE_STROKE_ID_PREFIX} />
      </g>
      <g data-sphere-arriving>
        <SphereStrokes spotlight={variant === "spotlight"} prefix={SPHERE_ARRIVING_ID_PREFIX} />
      </g>
    </svg>
  );
}

export function SphereBackdrop() {
  return (
    <div
      aria-hidden="true"
      data-grid
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden mask-depth-fog transition-opacity duration-150 ease-out motion-reduce:transition-none print:hidden"
    >
      <div className="absolute inset-0 opacity-55">
        <Sphere variant="base" />
      </div>
      <div className="absolute inset-0 grid-spotlight-240 transition-opacity duration-150 ease-out">
        <Sphere variant="spotlight" />
      </div>
    </div>
  );
}
