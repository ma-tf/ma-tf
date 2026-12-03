import { cva, type VariantProps } from "class-variance-authority";

const sphereVariants = cva("block h-full w-full", {
  variants: {
    variant: {
      base: "text-foreground/8",
      spotlight: "text-foreground/20",
    },
  },
  defaultVariants: {
    variant: "base",
  },
});

function Sphere({ variant }: VariantProps<typeof sphereVariants>) {
  return <canvas data-sphere-grid className={sphereVariants({ variant })} />;
}

export function SphereBackdrop() {
  return (
    <div
      aria-hidden="true"
      data-grid
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden transition-opacity duration-150 ease-out motion-reduce:transition-none print:hidden"
    >
      <div className="absolute inset-0">
        <Sphere variant="base" />
      </div>
      <div className="absolute inset-0 grid-spotlight-240 transition-opacity duration-150 ease-out">
        <Sphere variant="spotlight" />
      </div>
    </div>
  );
}
