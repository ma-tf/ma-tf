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

type ScriptedEntrance = {
  finish: () => void;
  start: () => void;
  end: () => void;
  cancel: () => void;
};

const running = new Set<ScriptedEntrance>();
const watchers = new Set<(started: boolean) => void>();

export function entranceDeclined(root: Document = document) {
  return prefersReducedMotion() || Boolean(root.documentElement.dataset.motion);
}

export function pageHasEntrance(root: ParentNode = document) {
  return root.querySelector(`${ENTRANCE_SELECTOR}, ${TYPEWRITER_SELECTOR}`) !== null;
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

function announce(started: boolean) {
  for (const watcher of Array.from(watchers)) watcher(started);
}

export function createScriptedEntrance(finish: () => void): ScriptedEntrance {
  const entrance: ScriptedEntrance = {
    finish,
    start: () => {
      running.add(entrance);
      announce(true);
    },
    end: () => {
      if (running.delete(entrance)) announce(false);
    },
    cancel: () => {
      running.delete(entrance);
    },
  };
  return entrance;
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
