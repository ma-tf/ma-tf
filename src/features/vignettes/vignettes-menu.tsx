import { TitleStop } from "@components/title-stop";
import { VignettesHeader, VignettesTitle } from "@features/vignettes/vignettes";

export const VIGNETTE_NAVIGATION_LINKS = [
  { href: "/", label: "Home" },
  { href: "/blog", label: "Blog" },
  { href: "/photography", label: "Photography" },
  { href: "/music", label: "Music" },
];

export function VignettesMenuTitle() {
  return (
    <VignettesHeader data-parallax-y={20}>
      <VignettesTitle className="border-x border-t border-vignettes-ink bg-vignettes-ink px-2">
        vignettes
        <TitleStop className="relative -top-3.25 align-top text-8xl leading-0 text-vignettes-400 dark:text-vignettes-800" />
      </VignettesTitle>
    </VignettesHeader>
  );
}
