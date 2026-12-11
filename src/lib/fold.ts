import { ENTRANCE_KEYFRAMES } from "@lib/client/entrance";

export const BELOW_FOLD_SELECTOR = '[data-fold="below"]';
export const SETTLED_FOLD_SELECTOR = '[data-fold="settled"]';
const CANDIDATE_SELECTOR = '[data-fold=""], [data-fold="settle"]';

type Box = { top: number; bottom: number };

type FoldPlace = "above" | "below";

export function fontsReady(root: Document = document): Promise<unknown> {
  return root.fonts?.ready ?? Promise.resolve();
}

export function foldPlace(box: Box, viewport: Box): FoldPlace {
  const top = Math.max(box.top, viewport.top);
  const bottom = Math.min(box.bottom, viewport.bottom);
  return bottom > top ? "above" : "below";
}

// Only a candidate an entrance applies to counts, so the fold is inert wherever none runs
// (reduced motion, a skip, print, an `md:`-only entrance below `md`).
function hasEntrance(element: HTMLElement): boolean {
  if (typeof element.getAnimations !== "function") return false;
  return element
    .getAnimations({ subtree: true })
    .some((animation) => ENTRANCE_KEYFRAMES.has((animation as CSSAnimation).animationName));
}

export function settleFold(root: Document = document) {
  const view = root.defaultView;
  if (!view) return;

  const viewport = { top: 0, bottom: view.innerHeight };
  const places = Array.from(root.querySelectorAll<HTMLElement>(CANDIDATE_SELECTOR))
    .filter(hasEntrance)
    .map((element) => {
      const { top, bottom } = element.getBoundingClientRect();
      const [, translateY] = view.getComputedStyle(element).translate.split(" ");
      const offset = Number.parseFloat(translateY ?? "") || 0;
      let box: Box = { top: top - offset, bottom: bottom - offset };
      for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        if (view.getComputedStyle(parent).overflowY === "visible") continue;
        const clip = parent.getBoundingClientRect();
        box = { top: Math.max(box.top, clip.top), bottom: Math.min(box.bottom, clip.bottom) };
      }
      return { element, place: foldPlace(box, viewport) };
    });

  for (const { element, place } of places) {
    const settles = element.dataset.fold === "settle";
    element.dataset.fold = settles && place === "below" ? "settled" : place;
  }
}
