import { afterFlight, entranceDeclined } from "@lib/client/entrance";
import { sections } from "@lib/page-inventory";

export const HOME_TITLE_START_MS = 400;
export const HOME_TITLE_STEP_MS = 150;
export const HOME_TITLE_FLICKER_MS = 1000;
const HOME_TITLE_GLYPH_BOUNDS: number[] = [0];
for (const { label } of sections) {
  HOME_TITLE_GLYPH_BOUNDS.push((HOME_TITLE_GLYPH_BOUNDS.at(-1) ?? 0) + label.length);
}
export const HOME_TITLE_GLYPH_OFFSETS = HOME_TITLE_GLYPH_BOUNDS.slice(0, -1);
export const HOME_TITLE_LETTERS = HOME_TITLE_GLYPH_BOUNDS.at(-1) ?? 0;

export const HOME_RESOLVE_STEP_MS = 20;
export const HOME_RESOLVE_MS = 90;
export const HOME_RESOLVE_FRAMES = 3;

export const HOME_RESOLVE_START_MS =
  HOME_TITLE_START_MS + (sections.length - 1) * HOME_TITLE_STEP_MS + HOME_TITLE_FLICKER_MS;

export function resolveSpan(letters: number) {
  if (letters <= 0) return 0;
  return (letters - 1) * HOME_RESOLVE_STEP_MS + HOME_RESOLVE_MS;
}

export const HOME_LOAD_MS = HOME_RESOLVE_START_MS + resolveSpan(HOME_TITLE_LETTERS);
export const HOME_FRAGMENT_START_MS = HOME_LOAD_MS + 1000;

export function startAfterHomeLoad(start: () => (() => void) | void): () => void {
  let cleanup: (() => void) | void;
  const delay = entranceDeclined() ? 0 : HOME_FRAGMENT_START_MS;
  if (delay === 0) {
    cleanup = start();
    return () => cleanup?.();
  }
  let timer = 0;
  const stopWaiting = afterFlight(() => {
    timer = window.setTimeout(() => {
      cleanup = start();
    }, delay);
  });
  return () => {
    stopWaiting();
    window.clearTimeout(timer);
    cleanup?.();
  };
}
