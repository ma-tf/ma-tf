export const BELOW_FOLD_SELECTOR = '[data-fold="below"]';
const CANDIDATE_SELECTOR = '[data-fold=""]';
const ENTRANCE_KEYFRAMES = new Set(["fadeUpFade", "fadeUpMove", "flickerIn"]);

type Box = { top: number; bottom: number };

export type FoldPlace = "above" | "below";

export function foldPlace(box: Box, viewport: Box): FoldPlace {
  const top = Math.max(box.top, viewport.top);
  const bottom = Math.min(box.bottom, viewport.bottom);
  return bottom > top ? "above" : "below";
}

function hasEntrance(element: HTMLElement): boolean {
  if (typeof element.getAnimations !== "function") return false;
  return element
    .getAnimations({ subtree: true })
    .some((animation) => ENTRANCE_KEYFRAMES.has((animation as CSSAnimation).animationName));
}

function entranceOffset(element: HTMLElement, view: Window): number {
  const [, y] = view.getComputedStyle(element).translate.split(" ");
  return Number.parseFloat(y ?? "") || 0;
}

function visibleBox(element: HTMLElement, view: Window): Box {
  const { top, bottom } = element.getBoundingClientRect();
  const offset = entranceOffset(element, view);
  let box = { top: top - offset, bottom: bottom - offset };
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (view.getComputedStyle(parent).overflowY === "visible") continue;
    const clip = parent.getBoundingClientRect();
    box = { top: Math.max(box.top, clip.top), bottom: Math.min(box.bottom, clip.bottom) };
  }
  return box;
}

export function settleFold(root: Document = document) {
  const view = root.defaultView;
  if (!view) return;

  const viewport = { top: 0, bottom: view.innerHeight };
  const places = Array.from(root.querySelectorAll<HTMLElement>(CANDIDATE_SELECTOR))
    .filter(hasEntrance)
    .map((element) => ({ element, place: foldPlace(visibleBox(element, view), viewport) }));

  for (const { element, place } of places) element.dataset.fold = place;
}
