import { MAX_ANCHOR, type Position, VIEWPORT_ANCHOR } from "@features/cursors/protocol";

const ANCHOR_SELECTOR = "[data-cursor-anchor]";

export type Point = { x: number; y: number };

const anchors = () => [...document.querySelectorAll(ANCHOR_SELECTOR)];

const rendered = (rect: DOMRect) => rect.width > 0 && rect.height > 0;

export function positionAt(x: number, y: number): Position {
  const anchor = document.elementFromPoint(x, y)?.closest(ANCHOR_SELECTOR);
  const index = anchor ? anchors().indexOf(anchor) : -1;
  const rect = anchor?.getBoundingClientRect();
  if (rect && rendered(rect) && index >= 0 && index <= MAX_ANCHOR) {
    return { anchor: index, x: (x - rect.left) / rect.width, y: (y - rect.top) / rect.height };
  }
  return { anchor: VIEWPORT_ANCHOR, x: x / window.innerWidth, y: y / window.innerHeight };
}

export function project({ anchor, x, y }: Position): Point | null {
  if (anchor === VIEWPORT_ANCHOR) return { x: x * window.innerWidth, y: y * window.innerHeight };
  const rect = anchors()[anchor]?.getBoundingClientRect();
  if (!rect || !rendered(rect)) return null;
  return { x: rect.left + x * rect.width, y: rect.top + y * rect.height };
}
