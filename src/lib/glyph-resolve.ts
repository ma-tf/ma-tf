import { startScriptedEntrance } from "@lib/client/entrance";
import {
  HOME_RESOLVE_FRAMES,
  HOME_RESOLVE_MS,
  HOME_RESOLVE_START_MS,
  HOME_RESOLVE_STEP_MS,
} from "@lib/home-load";
import { holdLoop, loopMs } from "@lib/sfx";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const LETTER = /^[A-Za-z]$/;
const TITLE_SELECTOR = "[data-title]";
const TITLE_GLYPH_SELECTOR = "[data-title] [data-glyph]";
const GLYPH_SELECTOR = "[data-glyph]";
const SFX_LEAD_PASSES = 1;

export const GLYPH_CLASS =
  "alien:relative alien:[-webkit-text-fill-color:transparent] alien:after:pointer-events-none alien:after:absolute alien:after:top-0 alien:after:left-1/2 alien:after:-translate-x-1/2 alien:after:font-precursor alien:after:[line-height:normal] alien:after:tracking-normal alien:after:content-glyph alien:after:[-webkit-text-fill-color:currentcolor]";

type ResolveOptions = {
  startDelay?: number;
  step?: number;
  duration?: number;
  frames?: number;
  random?: () => number;
  sound?: boolean;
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
  const duration = options.duration ?? HOME_RESOLVE_MS;
  const interval = duration / frames;
  const random = options.random ?? Math.random;
  const remaining = new Set(chars.filter((char) => char.dataset.resolved === undefined));
  const timers = new Map<HTMLElement, number>();
  let done = false;
  let releaseSfx: (() => void) | undefined;
  let sfxGroup: Element | null = null;
  let sfxClosed = !options.sound;
  let sfxTimer = 0;

  const silence = () => {
    sfxClosed = true;
    window.clearTimeout(sfxTimer);
    releaseSfx?.();
    releaseSfx = undefined;
  };

  const complete = () => {
    if (done) return;
    done = true;
    silence();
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
    const group = char.closest(TITLE_SELECTOR);
    if (frame === 0 && !sfxClosed && (!releaseSfx || group !== sfxGroup)) {
      releaseSfx?.();
      sfxGroup = group;
      releaseSfx = holdLoop("resolve");
    }
    char.dataset.glyph = randomGlyph(random);
    timers.set(
      char,
      window.setTimeout(() => scramble(char, frame + 1), interval),
    );
  };

  const starts: number[] = [];
  chars.forEach((char, index) => {
    if (!remaining.has(char)) return;
    const start = startDelay + index * step;
    starts.push(start);
    timers.set(
      char,
      window.setTimeout(() => scramble(char, 0), start),
    );
  });
  const [first = 0] = starts;
  const last = starts.at(-1) ?? 0;
  // Released a loop pass early so the tail rings out past the sweep; the schedule is fixed
  // here, so the release is set now rather than at the first scramble.
  if (starts.length > 0 && !sfxClosed) {
    const release = Math.max(first, last + duration - SFX_LEAD_PASSES * loopMs("resolve"));
    sfxTimer = window.setTimeout(silence, release);
  }

  const stop = () => {
    for (const timer of timers.values()) window.clearTimeout(timer);
    timers.clear();
  };

  if (remaining.size === 0) complete();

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
      silence();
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

export function startTitleResolve(): () => void {
  return startScriptedEntrance((end) => {
    const chars = Array.from(document.querySelectorAll<HTMLElement>(TITLE_GLYPH_SELECTOR)).sort(
      (a, b) => Number(a.dataset.glyphIndex) - Number(b.dataset.glyphIndex),
    );
    if (chars.every((char) => char.dataset.resolved !== undefined)) return undefined;

    const listeners = new AbortController();
    let handle: ResolveHandle | undefined;

    for (const title of Array.from(document.querySelectorAll<HTMLElement>(TITLE_SELECTOR))) {
      const finishTitle = () => {
        if (handle) {
          handle.finishWithin(title);
          return;
        }
        settleGlyphs(title);
        if (chars.some((char) => char.dataset.resolved === undefined)) return;
        listeners.abort();
        end();
      };
      title.addEventListener("pointerenter", finishTitle, { signal: listeners.signal });
      title.addEventListener("focusin", finishTitle, { signal: listeners.signal });
    }

    return {
      play: () =>
        new Promise<void>((resolved) => {
          handle = resolveGlyphs(chars, {
            startDelay: HOME_RESOLVE_START_MS,
            sound: true,
            onFinish: () => {
              listeners.abort();
              resolved();
            },
          });
        }),
      finish: () => {
        listeners.abort();
        if (handle) handle.finish();
        else for (const char of chars) char.dataset.resolved = "";
      },
      cancel: () => {
        listeners.abort();
        handle?.cancel();
      },
    };
  });
}
