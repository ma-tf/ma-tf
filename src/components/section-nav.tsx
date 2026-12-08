import type { ComponentProps } from "react";

import { NavButton } from "@components/nav-button";
import { sectionLinks, type PerSection } from "@lib/page-inventory";
import { cn } from "cn";

export function SectionNav({
  path,
  entrance,
  delays,
  variant,
  ...props
}: ComponentProps<"nav"> & {
  path: string;
  entrance?: string;
  delays?: PerSection<string>;
  variant?: ComponentProps<typeof NavButton>["variant"];
}) {
  return (
    <nav aria-label="Section navigation" {...props}>
      {sectionLinks(path).map(({ href, label }, index) => (
        <NavButton
          key={href}
          href={href}
          variant={variant}
          className={cn(entrance, delays?.[index])}
        >
          {label}
        </NavButton>
      ))}
    </nav>
  );
}
