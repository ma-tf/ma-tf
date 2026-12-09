import type { CSSProperties, ComponentProps } from "react";

import { NavButton } from "@components/nav-button";
import { sectionLinks } from "@lib/page-inventory";
import { stagger } from "@lib/stagger";

export function SectionNav({
  path,
  entrance,
  delays,
  variant,
  ...props
}: ComponentProps<"nav"> & {
  path: string;
  entrance?: string;
  delays?: { start: number; step: number };
  variant?: ComponentProps<typeof NavButton>["variant"];
}) {
  const delay = delays && stagger(delays.start, delays.step);
  return (
    <nav aria-label="Section navigation" {...props}>
      {sectionLinks(path).map(({ href, label }, index) => (
        <NavButton
          key={href}
          href={href}
          variant={variant}
          className={entrance}
          style={delay && ({ "--delay": delay(index) } as CSSProperties)}
        >
          {label}
        </NavButton>
      ))}
    </nav>
  );
}
