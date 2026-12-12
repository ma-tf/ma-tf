export const BEFORE_PREPARATION_EVENT = "astro:before-preparation";
export const BEFORE_SWAP_EVENT = "astro:before-swap";
export const AFTER_SWAP_EVENT = "astro:after-swap";
const PAGE_LOAD_EVENT = "astro:page-load";

type Cleanup = () => void;

export function onEveryPage(start: () => Cleanup | void, root: Document = document): Cleanup {
  let cleanup: Cleanup | undefined = start() ?? undefined;
  let swapped = false;

  const leave = () => {
    cleanup?.();
    cleanup = undefined;
    swapped = true;
  };

  const enter = () => {
    if (!swapped) return;
    swapped = false;
    cleanup = start() ?? undefined;
  };

  root.addEventListener(BEFORE_SWAP_EVENT, leave);
  root.addEventListener(PAGE_LOAD_EVENT, enter);

  return () => {
    root.removeEventListener(BEFORE_SWAP_EVENT, leave);
    root.removeEventListener(PAGE_LOAD_EVENT, enter);
    cleanup?.();
    cleanup = undefined;
  };
}
