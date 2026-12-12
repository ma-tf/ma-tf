import type { ComponentProps, ReactNode } from "react";

import { homeFragmentCopy } from "@features/home/home-fragments";
import { CDN_BASE } from "@lib/cdn";
import { ownerName } from "@lib/owner";
import { siteHost } from "@lib/site-host";
import { ArrowElbowRightIcon } from "@phosphor-icons/react";
import { cn } from "cn";

const fragmentPlaces = [
  "top-4 left-6",
  "top-8 left-1/3",
  "top-5 right-8",
  "top-1/3 right-1/4",
  "hidden md:block right-10 bottom-8",
  "hidden md:block bottom-12 left-1/2",
];

const fragments = homeFragmentCopy
  .filter((fragment, index, all) => all.findIndex((f) => f.topic === fragment.topic) === index)
  .map((fragment, index) => ({ text: fragment.text, place: fragmentPlaces[index] }));

function GreetingFragments() {
  return (
    <div
      aria-hidden="true"
      data-parallax={20}
      className="pointer-events-none absolute inset-0 select-none"
    >
      {fragments.map(({ text, place }) => (
        <p
          key={text}
          className={cn("absolute w-24 font-mono text-[4px] leading-tight text-white/50", place)}
        >
          {text}
        </p>
      ))}
    </div>
  );
}

const label =
  "flex items-center gap-2.5 text-xs font-bold tracking-widest text-muted-foreground uppercase";

export function GreetingBackground({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-greeting-page=""
      className={cn(
        "group/greeting-page relative z-1 min-h-dvh overflow-clip bg-background bg-linear-to-b from-muted to-background font-sans transition-opacity delay-400 duration-200 data-leaving:opacity-0",
        className,
      )}
      {...props}
    />
  );
}

export function GreetingOverlay({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-greeting-overlay=""
      data-markdown-skip=""
      role="dialog"
      aria-modal="true"
      aria-label="Greeting"
      className={cn(
        "fixed inset-0 z-60 hidden overflow-y-auto overscroll-contain in-data-greeting:block",
        className,
      )}
      {...props}
    />
  );
}

export function GreetingDots({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,color-mix(in_srgb,var(--color-foreground)_22%,transparent)_0.8px,transparent_1.2px)] [mask-image:linear-gradient(to_bottom,black,transparent_25%,transparent_75%,black)] bg-size-[10px_10px]",
        className,
      )}
      {...props}
    />
  );
}

export function Greeting({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "group/greeting relative z-1 mx-auto min-h-dvh w-full max-w-217 bg-muted transition-opacity delay-200 duration-200 group-data-leaving/greeting-page:opacity-0",
        className,
      )}
      {...props}
    />
  );
}

export function GreetingHeader({
  className,
  children,
  icon,
  ...props
}: ComponentProps<"header"> & { icon?: ReactNode }) {
  return (
    <header className={cn("relative h-66 overflow-hidden bg-muted", className)} {...props}>
      <img
        src={`${CDN_BASE}/greeting/pylons.avif`}
        alt=""
        data-parallax={15}
        className="absolute inset-0 size-full scale-105 object-cover object-[100%_45%] contrast-110 saturate-30 transition-[filter] duration-500 group-has-[[data-greeting-enter]:is(:hover,:focus-visible)]/greeting:saturate-100 motion-reduce:transition-none"
      />
      <div
        aria-hidden="true"
        data-parallax={30}
        className="absolute -inset-4 bg-[linear-gradient(color-mix(in_srgb,var(--color-white)_6%,transparent)_1px,transparent_1px),linear-gradient(90deg,color-mix(in_srgb,var(--color-white)_6%,transparent)_1px,transparent_1px)] [mask-image:linear-gradient(to_top_right,black,transparent,black)] bg-size-[8px_8px] opacity-80"
      />
      <GreetingFragments />
      <GreetingTitle icon={icon}>{children}</GreetingTitle>
    </header>
  );
}

function GreetingTitle({
  className,
  children,
  icon,
  ...props
}: ComponentProps<"div"> & { icon?: ReactNode }) {
  return (
    <div
      className={cn(
        "absolute top-42.5 left-6 flex items-center gap-2.5 text-white text-shadow-sm/90 md:left-20",
        className,
      )}
      {...props}
    >
      <span data-parallax={20}>{icon}</span>
      <div className="flex flex-col leading-none tracking-widest uppercase">
        <h1 data-parallax={25} className="text-xl font-semibold md:text-2xl">
          personal website
        </h1>
        <div className="flex items-center justify-between">
          <p data-parallax={25} className="text-2xs">
            {siteHost}
          </p>
          <span data-parallax={25}>{children}</span>
        </div>
      </div>
    </div>
  );
}

export function GreetingPlate() {
  return (
    <div aria-hidden="true" className="relative z-2 h-0 overflow-x-clip drop-shadow-chrome">
      <img
        src={`${CDN_BASE}/misc/mobiletopchrome.png`}
        alt=""
        className="absolute -top-7 left-1/2 h-14 w-217 max-w-none -translate-x-1/2"
      />
    </div>
  );
}

type GreetingContentProps = ComponentProps<"section"> & {
  caption?: string | undefined;
  version: string;
};

export function GreetingContent({
  caption,
  version,
  className,
  children,
  ...props
}: GreetingContentProps) {
  return (
    <section
      className={cn(
        "flex flex-col items-start pt-14.5 pr-6 pl-8 transition-opacity duration-200 group-data-leaving/greeting-page:opacity-0 md:pr-0 md:pl-20.5",
        className,
      )}
      {...props}
    >
      <p
        className={cn(
          label,
          "min-w-61 border-b border-dotted border-muted-foreground pb-2 text-muted-foreground/50",
        )}
      >
        {caption}
      </p>
      <p className={cn(label, "mt-2.5")}>personal_website.{version}</p>
      <p className={cn(label, "mt-7.5")}>
        full-stack developer [circa 2018]
        <ArrowElbowRightIcon aria-hidden="true" className="size-5" />
      </p>
      <div className="relative mt-9 flex items-center">
        <span
          aria-hidden="true"
          className="absolute -left-8 h-px w-6 bg-muted-foreground md:-left-20.5 md:w-18"
        />
        {children}
      </div>
      <p className="mt-29 text-2xs font-bold tracking-wider text-muted-foreground/50 uppercase">
        Copyright © 2026 {ownerName}
      </p>
    </section>
  );
}
