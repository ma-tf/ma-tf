import type { ComponentProps } from "react";

import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

export const washTintClasses = {
  gray: "bg-linear-to-l from-foreground/35 via-foreground/20 to-foreground/10",
  taupe:
    "bg-linear-to-l from-taupe-400/75 via-taupe-400/45 to-taupe-400/20 dark:from-taupe-800/75 dark:via-taupe-800/45 dark:to-taupe-800/20",
  blue: "bg-linear-to-l from-vignettes-400/75 via-vignettes-400/45 to-vignettes-400/20 dark:from-vignettes-800/75 dark:via-vignettes-800/45 dark:to-vignettes-800/20",
  cyan: "bg-linear-to-l from-cyan-400/75 via-cyan-400/45 to-cyan-400/20 dark:from-cyan-800/75 dark:via-cyan-800/45 dark:to-cyan-800/20",
  emerald:
    "bg-linear-to-l from-emerald-100/75 via-emerald-100/45 to-emerald-100/20 dark:from-emerald-900/75 dark:via-emerald-900/45 dark:to-emerald-900/20",
  ember:
    "bg-linear-to-l from-ember-400/75 via-ember-400/45 to-ember-400/20 dark:from-ember-800/75 dark:via-ember-800/45 dark:to-ember-800/20",
  plum: "bg-linear-to-l from-plum-400/75 via-plum-400/45 to-plum-400/20 dark:from-plum-800/75 dark:via-plum-800/45 dark:to-plum-800/20",
} as const;

export type WashColor = keyof typeof washTintClasses;

const washVariants = cva(
  "pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-150 ease-out motion-reduce:transition-none",
  {
    variants: {
      color: washTintClasses,
    },
    defaultVariants: {
      color: "gray",
    },
  },
);

export function Wash({
  className,
  color,
  ...props
}: ComponentProps<"span"> & VariantProps<typeof washVariants>) {
  return (
    <span
      aria-hidden="true"
      data-wash={color ?? "gray"}
      className={cn(washVariants({ color, className }))}
      {...props}
    />
  );
}
