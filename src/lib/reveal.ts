import { gateEntrance } from "@lib/client/entrance";
import { BELOW_FOLD_SELECTOR, fontsReady, settleFold } from "@lib/fold";

const REVEAL_SELECTOR = `[class*="animate-reveal"], ${BELOW_FOLD_SELECTOR}`;
const REVEALED_CLASS = "is-revealed";
const REVEAL_MARGIN = "0px 0px 10% 0px";
const REVEAL_THRESHOLD = 0.4;
// Any sliver, so one that settling layout or parallax nudges into view never sits blank.
const BELOW_FOLD_THRESHOLD = 0;

export function startReveal() {
  let stopped = false;
  let stopWaiting: (() => void) | undefined;

  void fontsReady().then(() => {
    if (stopped) return;
    settleFold();
    const elements = Array.from(document.querySelectorAll<HTMLElement>(REVEAL_SELECTOR));
    if (elements.length === 0) return;
    stopWaiting = gateEntrance(
      () => {
        if (!("IntersectionObserver" in window)) {
          for (const element of elements) reveal(element);
          return;
        }

        const watch = (threshold: number) => {
          const observer = new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                reveal(entry.target);
                observer.unobserve(entry.target);
              }
            },
            { rootMargin: REVEAL_MARGIN, threshold },
          );
          return observer;
        };
        const utilities = watch(REVEAL_THRESHOLD);
        const belowFold = watch(BELOW_FOLD_THRESHOLD);

        for (const element of elements) {
          (element.dataset?.fold === "below" ? belowFold : utilities).observe(element);
        }
        return () => {
          utilities.disconnect();
          belowFold.disconnect();
        };
      },
      { declined: "hold" },
    );
  });

  return () => {
    stopped = true;
    stopWaiting?.();
  };
}

function reveal(element: Element) {
  const target = element as HTMLElement;
  if (target.dataset?.fold === "below") target.dataset.fold = "revealed";
  else target.classList.add(REVEALED_CLASS);
}
