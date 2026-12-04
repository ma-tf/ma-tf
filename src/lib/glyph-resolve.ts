import {
  HOME_RESOLVE_FRAMES,
  HOME_RESOLVE_MS,
  HOME_RESOLVE_START_MS,
  HOME_RESOLVE_STEP_MS,
  homeMotionDeclined,
} from "@lib/home-load";
import { afterFlight } from "@lib/page-lifecycle";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const LETTER = /^[A-Za-z]$/;
const TITLE_SELECTOR = "[data-title]";
const TITLE_GLYPH_SELECTOR = "[data-title] [data-glyph]";
const GLYPH_SELECTOR = "[data-glyph]";

export const GLYPH_CLASS =
  "alien:relative alien:[-webkit-text-fill-color:transparent] alien:after:pointer-events-none alien:after:absolute alien:after:top-0 alien:after:left-1/2 alien:after:-translate-x-1/2 alien:after:font-precursor alien:after:[line-height:normal] alien:after:tracking-normal alien:after:content-glyph alien:after:[-webkit-text-fill-color:currentcolor]";

export const RESOLVE_START_EVENT = "resolve:start";
export const RESOLVE_END_EVENT = "resolve:end";

type ResolveOptions = {
  startDelay?: number;
  step?: number;
  duration?: number;
  frames?: number;
  random?: () => number;
  onFinish?: () => void;
};

export type ResolveHandle = {
  finish: () => void;
  cancel: () => void;
  finishWithin: (root: Node) => void;
};

export function randomGlyph(random: () => number = Math.random) {
  return GLYPHS[Math.floor(random() * GLYPHS.length)] ?? "A";
}

export function markGlyphs(chars: Iterable<HTMLElement>, random: () => number = Math.random) {
  const marked: HTMLElement[] = [];
  for (const char of chars) {
    const text = char.textContent ?? "";
    if (text.trim() === "") continue;
    char.classList.add(...GLYPH_CLASS.split(" "));
    char.dataset.glyph = LETTER.test(text) ? text : randomGlyph(random);
    delete char.dataset.resolved;
    marked.push(char);
  }
  return marked;
}

export function settleGlyphs(root: ParentNode) {
  for (const char of Array.from(root.querySelectorAll<HTMLElement>(GLYPH_SELECTOR))) {
    char.dataset.resolved = "";
  }
}

export function resolveGlyphs(chars: HTMLElement[], options: ResolveOptions = {}): ResolveHandle {
  const startDelay = options.startDelay ?? 0;
  const step = options.step ?? HOME_RESOLVE_STEP_MS;
  const frames = Math.max(1, options.frames ?? HOME_RESOLVE_FRAMES);
  const interval = (options.duration ?? HOME_RESOLVE_MS) / frames;
  const random = options.random ?? Math.random;
  const remaining = new Set(chars);
  const timers = new Map<HTMLElement, number>();
  let done = false;

  const complete = () => {
    if (done) return;
    done = true;
    options.onFinish?.();
  };

  const settle = (char: HTMLElement) => {
    window.clearTimeout(timers.get(char));
    timers.delete(char);
    if (!remaining.delete(char)) return;
    char.dataset.resolved = "";
    if (remaining.size === 0) complete();
  };

  const scramble = (char: HTMLElement, frame: number) => {
    if (frame >= frames) {
      settle(char);
      return;
    }
    char.dataset.glyph = randomGlyph(random);
    timers.set(
      char,
      window.setTimeout(() => scramble(char, frame + 1), interval),
    );
  };

  const stopWaiting = afterFlight(() => {
    chars.forEach((char, index) => {
      if (!remaining.has(char)) return;
      timers.set(
        char,
        window.setTimeout(() => scramble(char, 0), startDelay + index * step),
      );
    });
  });

  const stop = () => {
    stopWaiting();
    for (const timer of timers.values()) window.clearTimeout(timer);
    timers.clear();
  };

  if (chars.length === 0) complete();

  return {
    finish: () => {
      if (done) return;
      stop();
      for (const char of Array.from(remaining)) settle(char);
    },
    cancel: () => {
      if (done) return;
      done = true;
      stop();
      remaining.clear();
    },
    finishWithin: (root: Node) => {
      if (done) return;
      for (const char of Array.from(remaining)) {
        if (root.contains(char)) settle(char);
      }
    },
  };
}

let finishCurrent: (() => void) | null = null;

export function isResolveRunning() {
  return finishCurrent !== null;
}

export function finishResolve() {
  finishCurrent?.();
}

function titleGlyphs() {
  return Array.from(document.querySelectorAll<HTMLElement>(TITLE_GLYPH_SELECTOR)).sort(
    (a, b) => Number(a.dataset.glyphIndex) - Number(b.dataset.glyphIndex),
  );
}

export function startTitleResolve(): () => void {
  if (homeMotionDeclined()) return () => {};

  const chars = titleGlyphs().filter((char) => char.dataset.resolved === undefined);
  if (chars.length === 0) return () => {};

  const listeners = new AbortController();
  const handle = resolveGlyphs(chars, {
    startDelay: HOME_RESOLVE_START_MS,
    onFinish: () => {
      listeners.abort();
      finishCurrent = null;
      window.dispatchEvent(new Event(RESOLVE_END_EVENT));
    },
  });

  for (const title of Array.from(document.querySelectorAll<HTMLElement>(TITLE_SELECTOR))) {
    const finishTitle = () => handle.finishWithin(title);
    title.addEventListener("pointerenter", finishTitle, { signal: listeners.signal });
    title.addEventListener("focusin", finishTitle, { signal: listeners.signal });
  }

  finishCurrent = handle.finish;
  window.dispatchEvent(new Event(RESOLVE_START_EVENT));

  return () => {
    listeners.abort();
    handle.cancel();
    if (finishCurrent === handle.finish) finishCurrent = null;
  };
}
