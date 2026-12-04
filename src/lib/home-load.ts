import { afterFlight } from "@lib/page-lifecycle";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export const HOME_TITLE_COUNT = 6;
export const HOME_TITLE_START_MS = 400;
export const HOME_TITLE_STEP_MS = 150;
export const HOME_TITLE_FLICKER_MS = 1000;
export const HOME_TITLE_LETTERS = 45;

export const HOME_RESOLVE_STEP_MS = 20;
export const HOME_RESOLVE_MS = 90;
export const HOME_RESOLVE_FRAMES = 3;

export const HOME_RESOLVE_START_MS =
  HOME_TITLE_START_MS + (HOME_TITLE_COUNT - 1) * HOME_TITLE_STEP_MS + HOME_TITLE_FLICKER_MS;

export function resolveSpan(letters: number) {
  if (letters <= 0) return 0;
  return (letters - 1) * HOME_RESOLVE_STEP_MS + HOME_RESOLVE_MS;
}

export const HOME_LOAD_MS = HOME_RESOLVE_START_MS + resolveSpan(HOME_TITLE_LETTERS);

export function homeMotionDeclined() {
  return (
    window.matchMedia(REDUCED_MOTION_QUERY).matches ||
    Boolean(document.documentElement.dataset.motion)
  );
}

export function homeLoadDelay() {
  return homeMotionDeclined() ? 0 : HOME_LOAD_MS;
}

export function startAfterHomeLoad(start: () => (() => void) | void): () => void {
  let cleanup: (() => void) | void;
  const delay = homeLoadDelay();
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
