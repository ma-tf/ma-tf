import {
  RESOLVE_END_EVENT,
  RESOLVE_START_EVENT,
  finishResolve,
  isResolveRunning,
} from "@lib/glyph-resolve";
import { forgetAllVisits, forgetVisit } from "@lib/root-state";
import {
  TYPEWRITER_END_EVENT,
  TYPEWRITER_START_EVENT,
  finishTypewriter,
  isTypewriterRunning,
} from "@lib/typewriter";
import { navigate } from "astro:transitions/client";

const CONTROL_SELECTOR = "[data-motion-control]";
const ENTRANCE_SELECTOR =
  '[class*="animate-fade-up"], [class*="animate-fade-in"]:not([class*="animate-fade-in-scroll"])';
const TYPEWRITER_SELECTOR = "[data-typewriter]";
const ENTRANCE_OR_TYPEWRITER = `${ENTRANCE_SELECTOR}, ${TYPEWRITER_SELECTOR}`;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const FALLBACK_TIMEOUT = 5000;
const LONG_PRESS_MS = 500;
const LONG_PRESS_SLOP_PX = 10;
const RELEASE_CLICK_WINDOW_MS = 100;

type MotionMode = "skip" | "reset" | "hidden";

const LABELS: Record<Exclude<MotionMode, "hidden">, string> = {
  skip: "Skip animations",
  reset: "Reset animations",
};

const TITLES: Record<Exclude<MotionMode, "hidden">, string> = {
  skip: LABELS.skip,
  reset: "Reset animations (shift-click or long-press for every page)",
};

let activeControls = new Set<HTMLElement>();
let teardown: (() => void) | null = null;
let swallowReleaseClick = false;

const stopMotionControl = () => teardown?.();

export function startMotionControl(): () => void {
  const controls = Array.from(document.querySelectorAll<HTMLElement>(CONTROL_SELECTOR));
  if (controls.length === 0) return stopMotionControl;
  if (controls.every((control) => activeControls.has(control))) return stopMotionControl;

  teardown?.();

  activeControls = new Set(controls);

  const running = new Set<Animation>();
  let fallback = 0;

  const setMode = (mode: MotionMode) => {
    for (const control of controls) {
      control.dataset.mode = mode;
      control.dataset.sfx = mode === "reset" ? "click hover focus" : "click";
      if (mode === "hidden") continue;
      control.setAttribute("aria-label", LABELS[mode]);
      control.setAttribute("title", TITLES[mode]);
    }
  };

  const settleIfIdle = () => {
    if (running.size === 0 && !(isTypewriterRunning() || isResolveRunning())) setMode("reset");
  };

  const settle = (animation: Animation) => {
    running.delete(animation);
    settleIfIdle();
  };

  const isResetMode = () => controls[0]?.dataset.mode === "reset";

  const replayHere = () => void navigate(window.location.href, { history: "replace" });

  const replayEveryPage = () => {
    forgetAllVisits();
    replayHere();
  };

  let pressTimer = 0;
  let pressOrigin: { x: number; y: number } | null = null;

  const cancelPress = () => {
    window.clearTimeout(pressTimer);
    pressOrigin = null;
  };

  const onPointerDown = (event: PointerEvent) => {
    cancelPress();
    swallowReleaseClick = false;
    if (event.pointerType !== "touch" || !isResetMode()) return;
    pressOrigin = { x: event.clientX, y: event.clientY };
    pressTimer = window.setTimeout(() => {
      pressOrigin = null;
      if (!isResetMode()) return;
      swallowReleaseClick = true;
      const released = new AbortController();
      const release = () => {
        released.abort();
        window.setTimeout(() => {
          swallowReleaseClick = false;
        }, RELEASE_CLICK_WINDOW_MS);
      };
      const releaseOptions = { capture: true, signal: released.signal };
      window.addEventListener("pointerup", release, releaseOptions);
      window.addEventListener("pointercancel", release, releaseOptions);
      replayEveryPage();
    }, LONG_PRESS_MS);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!pressOrigin) return;
    const drift = Math.hypot(event.clientX - pressOrigin.x, event.clientY - pressOrigin.y);
    if (drift > LONG_PRESS_SLOP_PX) cancelPress();
  };

  const onContextMenu = (event: Event) => {
    if (pressOrigin || swallowReleaseClick) event.preventDefault();
  };

  const onClick = (event: MouseEvent) => {
    if (swallowReleaseClick) {
      swallowReleaseClick = false;
      return;
    }
    if (isResetMode()) {
      if (event.shiftKey) {
        replayEveryPage();
        return;
      }
      forgetVisit(location.pathname);
      replayHere();
    } else {
      document.documentElement.dataset.motion = "skipped";
      finishTypewriter();
      finishResolve();
      setMode("reset");
    }
  };

  const onScriptedStart = () => setMode("skip");
  const onScriptedEnd = () => settleIfIdle();

  const listenerScope = new AbortController();
  for (const control of controls) {
    const options = { signal: listenerScope.signal };
    control.addEventListener("click", onClick, options);
    control.addEventListener("pointerdown", onPointerDown, options);
    control.addEventListener("pointermove", onPointerMove, options);
    control.addEventListener("pointerup", cancelPress, options);
    control.addEventListener("pointercancel", cancelPress, options);
    control.addEventListener("pointerleave", cancelPress, options);
    control.addEventListener("contextmenu", onContextMenu, options);
  }
  window.addEventListener(TYPEWRITER_START_EVENT, onScriptedStart);
  window.addEventListener(TYPEWRITER_END_EVENT, onScriptedEnd);
  window.addEventListener(RESOLVE_START_EVENT, onScriptedStart);
  window.addEventListener(RESOLVE_END_EVENT, onScriptedEnd);

  teardown = () => {
    window.clearTimeout(fallback);
    cancelPress();
    listenerScope.abort();
    window.removeEventListener(TYPEWRITER_START_EVENT, onScriptedStart);
    window.removeEventListener(TYPEWRITER_END_EVENT, onScriptedEnd);
    window.removeEventListener(RESOLVE_START_EVENT, onScriptedStart);
    window.removeEventListener(RESOLVE_END_EVENT, onScriptedEnd);
    running.clear();
    activeControls = new Set();
    teardown = null;
  };

  const reduced = window.matchMedia(REDUCED_MOTION_QUERY).matches;
  const hasEntrance = document.querySelector(ENTRANCE_OR_TYPEWRITER) !== null;
  let mode: MotionMode | null = null;
  if (reduced || !hasEntrance) mode = "hidden";
  else if (document.documentElement.dataset.motion) mode = "reset";
  if (mode) {
    setMode(mode);
    return stopMotionControl;
  }

  setMode("skip");

  const watch = (animation: Animation) => {
    if (animation.playState === "finished") return;
    running.add(animation);
    void animation.finished.then(
      () => settle(animation),
      () => settle(animation),
    );
  };

  document
    .querySelectorAll<HTMLElement>(ENTRANCE_SELECTOR)
    .forEach((element) => element.getAnimations().forEach(watch));

  settleIfIdle();

  fallback = window.setTimeout(settleIfIdle, FALLBACK_TIMEOUT);

  return stopMotionControl;
}
