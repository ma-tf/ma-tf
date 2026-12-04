import { TitleStop } from "@components/title-stop";
import { VignettesHeader, VignettesTitle } from "@features/vignettes/vignettes";

export function VignettesMenuTitle() {
  return (
    <VignettesHeader data-parallax-y={20}>
      <VignettesTitle className="animate-fade-in border-x border-t border-vignettes-ink bg-vignettes-ink px-2 animation-delay-400">
        vignettes
        <TitleStop className="text-vignettes-400 dark:text-vignettes-800" />
      </VignettesTitle>
    </VignettesHeader>
  );
}
