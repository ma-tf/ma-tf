import type { ComponentProps } from "react";

import { SPHERE_START_ANGLE, sphereStrokes } from "@features/home/runtime/sphere-geometry";
import { cva, type VariantProps } from "class-variance-authority";

const SPHERE_STROKE_ID_PREFIX = "sphere-stroke";

const SPHERE_PATHS = sphereStrokes(SPHERE_START_ANGLE);

const sphereStrokeId = (index: number) => `${SPHERE_STROKE_ID_PREFIX}-${index}`;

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

export function Sphere({
  variant,
  ...props
}: ComponentProps<"svg"> & VariantProps<typeof sphereVariants>) {
  return (
    <svg
      viewBox="0 0 1000 1000"
      preserveAspectRatio="xMidYMid slice"
      focusable="false"
      data-sphere-grid
      className={sphereVariants({ variant })}
      {...props}
    >
      {variant === "spotlight"
        ? SPHERE_PATHS.map((_, i) => <use key={i} href={`#${sphereStrokeId(i)}`} />)
        : SPHERE_PATHS.map((_, i) => <path key={i} id={sphereStrokeId(i)} />)}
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
