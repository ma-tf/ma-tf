import { prefersReducedMotion } from "@lib/client/reduced-motion";

export const ENTRANCE_SELECTOR =
  '[class*="animate-fade-up"], [class*="animate-fade-in"]:not([class*="animate-fade-in-scroll"])';
export const ENTRANCE_KEYFRAMES: ReadonlySet<string> = new Set([
  "fadeUpFade",
  "fadeUpMove",
  "flickerIn",
]);

export const TYPEWRITER_SELECTOR = "[data-typewriter]";
const FLIGHT_ATTRIBUTE = "data-flight";

type Cleanup = () => void;
type Start = () => Cleanup | void;

const noop: Cleanup = () => {};

export type EntranceGate = {
  declined: "drop" | "start" | "hold";
  delay?: number;
  dropped?: () => void;
};

export type ScriptedEntrance = {
  play: () => Promise<unknown>;
  finish: () => void;
  cancel: () => void;
};

type Registration = { finish: () => void };

const running = new Set<Registration>();
const watchers = new Set<(started: boolean) => void>();

function entranceDeclined(root: Document) {
  return prefersReducedMotion() || Boolean(root.documentElement.dataset.motion);
}

export function pageHasEntrance(root: ParentNode = document) {
  return root.querySelector(`${ENTRANCE_SELECTOR}, ${TYPEWRITER_SELECTOR}`) !== null;
}

export function gateEntrance(
  start: Start,
  { declined, delay = 0, dropped }: EntranceGate,
  root: Document = document,
): Cleanup {
  if (declined !== "hold" && entranceDeclined(root)) {
    if (declined === "start") return start() ?? noop;
    dropped?.();
    return noop;
  }

  let cleanup: Cleanup | void;
  let timer = 0;
  const run = () => {
    if (declined === "drop" && entranceDeclined(root)) {
      dropped?.();
      return;
    }
    cleanup = start();
  };
  const land = () => {
    if (delay === 0) {
      run();
      return;
    }
    timer = window.setTimeout(run, delay);
  };

  const html = root.documentElement;
  let observer: MutationObserver | undefined;
  if (html.hasAttribute(FLIGHT_ATTRIBUTE)) {
    const watching = new MutationObserver(() => {
      if (html.hasAttribute(FLIGHT_ATTRIBUTE)) return;
      watching.disconnect();
      land();
    });
    watching.observe(html, { attributes: true, attributeFilter: [FLIGHT_ATTRIBUTE] });
    observer = watching;
  } else {
    land();
  }

  return () => {
    observer?.disconnect();
    if (timer) window.clearTimeout(timer);
    cleanup?.();
  };
}

function announce(started: boolean) {
  for (const watcher of Array.from(watchers)) watcher(started);
}

export function startScriptedEntrance(
  prepare: (end: () => void) => ScriptedEntrance | undefined,
  root: Document = document,
): Cleanup {
  if (entranceDeclined(root)) return noop;

  let settled = false;
  let stopWaiting = noop;

  const settle = () => {
    if (settled) return false;
    settled = true;
    stopWaiting();
    running.delete(registration);
    return true;
  };

  const end = () => {
    if (settle()) announce(false);
  };

  const registration: Registration = {
    finish: () => {
      if (settled) return;
      stopWaiting();
      try {
        run?.finish();
      } finally {
        end();
      }
    },
  };

  const run = prepare(end);
  if (!run || settled) return noop;

  running.add(registration);
  announce(true);
  if (settled) return noop;

  stopWaiting = gateEntrance(
    () => {
      let playing: Promise<unknown>;
      try {
        playing = run.play();
      } catch (error) {
        end();
        throw error;
      }
      void playing.then(end, end);
    },
    { declined: "hold" },
    root,
  );

  return () => {
    if (settle()) run.cancel();
  };
}

export function scriptedEntranceRunning() {
  return running.size > 0;
}

export function finishScriptedEntrances() {
  for (const entrance of Array.from(running)) entrance.finish();
}

export function watchScriptedEntrances(watcher: (started: boolean) => void): Cleanup {
  watchers.add(watcher);
  return () => {
    watchers.delete(watcher);
  };
}
