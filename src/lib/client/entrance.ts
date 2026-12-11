import { prefersReducedMotion } from "@lib/client/reduced-motion";
import { forgetAllVisits, forgetGreeting, forgetVisit, markMotionSkipped } from "@lib/root-state";

export const ENTRANCE_SELECTOR =
  '[class*="animate-fade-up"], [class*="animate-fade-in"]:not([class*="animate-fade-in-scroll"])';
export const ENTRANCE_KEYFRAMES: ReadonlySet<string> = new Set([
  "fadeUpFade",
  "fadeUpMove",
  "flickerIn",
]);

export const TYPEWRITER_SELECTOR = "[data-typewriter]";
const HOLD_ATTRIBUTES = ["data-flight", "data-greeting"];
const GREETING_PATH = "/greeting";
const UNKNOWN_REMAINING_MS = 5000;
// An animation's `finished` can fail to settle.
const FALLBACK_MARGIN_MS = 1000;

type Cleanup = () => void;
type Start = () => Cleanup | void;

const noop: Cleanup = () => {};

type EntranceGate = {
  declined: "drop" | "start" | "hold";
  delay?: number;
  dropped?: () => void;
};

export type EntrancePhase =
  | "waiting"
  | "running"
  | "finished"
  | "skipped"
  | "revisit"
  | "declined"
  | "none";

type EntranceControl = {
  skip: () => void;
  replay: (everyPage?: boolean) => void;
  stop: Cleanup;
};

type ScriptedEntrance = {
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

function whenLanded(html: HTMLElement, land: () => void): Cleanup {
  const held = () => HOLD_ATTRIBUTES.some((name) => html.hasAttribute(name));
  if (!held()) {
    land();
    return noop;
  }
  const watching = new MutationObserver(() => {
    if (held()) return;
    watching.disconnect();
    land();
  });
  watching.observe(html, { attributes: true, attributeFilter: HOLD_ATTRIBUTES });
  return () => watching.disconnect();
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

  const stopLanding = whenLanded(root.documentElement, land);

  return () => {
    stopLanding();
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

function remainingMs(animation: Animation) {
  const end = animation.effect?.getComputedTiming().endTime;
  const { currentTime, playbackRate } = animation;
  if (typeof end !== "number" || typeof currentTime !== "number" || !Number.isFinite(end)) {
    return UNKNOWN_REMAINING_MS;
  }
  return Math.max(0, (end - currentTime) / (Math.abs(playbackRate) || 1));
}

export function startEntrancePhase(
  onPhase: (phase: EntrancePhase) => void,
  root: Document = document,
): EntranceControl {
  const view = root.defaultView ?? window;
  const tracked = new Set<Animation>();
  const seen = new WeakSet<Animation>();
  const listening = new AbortController();
  let phase: EntrancePhase | undefined;
  let landed = false;
  let fallback = 0;
  let settling = 0;
  let stopLanding = noop;
  let stopWatching = noop;

  const show = (next: EntrancePhase) => {
    if (next === phase) return;
    phase = next;
    onPhase(next);
  };

  const quit = () => {
    listening.abort();
    stopLanding();
    stopWatching();
    view.clearTimeout(fallback);
    view.cancelAnimationFrame(settling);
    tracked.clear();
  };

  const finish = () => {
    quit();
    show("finished");
  };

  const track = (animation: Animation) => {
    const { animationName } = animation as CSSAnimation;
    if (seen.has(animation) || animation.playState === "finished") return;
    if (!ENTRANCE_KEYFRAMES.has(animationName)) return;
    seen.add(animation);
    tracked.add(animation);
    const done = () => {
      if (tracked.delete(animation)) update();
    };
    void animation.finished.then(done, done);
  };

  const scan = () => {
    if (tracked.size > 0 || scriptedEntranceRunning()) return true;
    for (const element of Array.from(root.querySelectorAll(ENTRANCE_SELECTOR))) {
      element.getAnimations().forEach(track);
    }
    return tracked.size > 0 || scriptedEntranceRunning();
  };

  const run = () => {
    view.cancelAnimationFrame(settling);
    settling = 0;
    view.clearTimeout(fallback);
    if (!scriptedEntranceRunning()) {
      const due = Math.max(...Array.from(tracked, remainingMs));
      fallback = view.setTimeout(finish, due + FALLBACK_MARGIN_MS);
    }
    show("running");
  };

  const update = () => {
    if (listening.signal.aborted) return;
    if (!landed) {
      show("waiting");
      return;
    }
    if (scan()) {
      run();
      return;
    }
    if (settling) return;
    settling = view.requestAnimationFrame(() => {
      settling = 0;
      if (scan()) run();
      else finish();
    });
  };

  const control: EntranceControl = {
    skip: () => {
      if (phase !== "waiting" && phase !== "running") return;
      quit();
      markMotionSkipped(root);
      finishScriptedEntrances();
      show("skipped");
    },
    replay: (everyPage = false) => {
      if (everyPage) {
        forgetAllVisits();
        forgetGreeting();
      } else forgetVisit(view.location.pathname);
      // The greeting overlay would paint over a flight to the homepage, so a full reset
      // starts again from the greeting page instead.
      const href = everyPage ? GREETING_PATH : view.location.href;
      void import("astro:transitions/client").then(({ navigate }) =>
        navigate(href, { history: "replace" }),
      );
    },
    stop: quit,
  };

  const { motion } = root.documentElement.dataset;
  let settled: EntrancePhase | undefined;
  if (prefersReducedMotion()) settled = "declined";
  else if (!pageHasEntrance(root)) settled = "none";
  else if (motion) settled = motion === "revisit" ? "revisit" : "skipped";
  if (settled) {
    show(settled);
    return control;
  }

  root.addEventListener(
    "animationstart",
    (event) => {
      const { target } = event;
      if (!(target instanceof Element) || !target.matches(ENTRANCE_SELECTOR)) return;
      target.getAnimations().forEach(track);
      update();
    },
    { capture: true, signal: listening.signal },
  );
  stopWatching = watchScriptedEntrances(update);
  stopLanding = whenLanded(root.documentElement, () => {
    landed = true;
    update();
  });
  if (!landed) show("waiting");
  return control;
}
