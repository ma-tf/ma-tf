import type { CSSProperties, ComponentProps } from "react";

import { NavButton } from "@components/nav-button";
import { linkTarget } from "@features/vignettes/vignettes-redirect";
import { sectionLinks } from "@lib/page-inventory";

export function SectionNav({
  path,
  entrance,
  delay,
  variant,
  ...props
}: ComponentProps<"nav"> & {
  path: string;
  entrance?: string;
  delay?: (index: number) => string;
  variant?: ComponentProps<typeof NavButton>["variant"];
}) {
  return (
    <nav aria-label="Section navigation" {...props}>
      {sectionLinks(path).map(({ href, label }, index) => (
        <NavButton
          key={href}
          href={linkTarget(href)}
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
