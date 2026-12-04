export const BEFORE_SWAP_EVENT = "astro:before-swap";
export const AFTER_SWAP_EVENT = "astro:after-swap";
const PAGE_LOAD_EVENT = "astro:page-load";
const FLIGHT_ATTRIBUTE = "data-flight";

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

export function afterFlight(start: () => void, root: Document = document): Cleanup {
  const html = root.documentElement;
  if (!html.hasAttribute(FLIGHT_ATTRIBUTE)) {
    start();
    return () => {};
  }

  const observer = new MutationObserver(() => {
    if (html.hasAttribute(FLIGHT_ATTRIBUTE)) return;
    observer.disconnect();
    start();
  });
  observer.observe(html, { attributes: true, attributeFilter: [FLIGHT_ATTRIBUTE] });
  return () => observer.disconnect();
}
