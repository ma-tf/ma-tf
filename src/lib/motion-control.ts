import {
  RESOLVE_END_EVENT,
  RESOLVE_START_EVENT,
  finishResolve,
  isResolveRunning,
} from "@lib/glyph-resolve";
import { forgetVisit } from "@lib/root-state";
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

type MotionMode = "skip" | "reset" | "hidden";

const LABELS: Record<Exclude<MotionMode, "hidden">, string> = {
  skip: "Skip animations",
  reset: "Reset animations",
};

let activeControls = new Set<HTMLElement>();
let teardown: (() => void) | null = null;

const initialMode = (): MotionMode | null => {
  const reduced = window.matchMedia(REDUCED_MOTION_QUERY).matches;
  const hasEntrance = document.querySelector(ENTRANCE_OR_TYPEWRITER) !== null;

  if (reduced || !hasEntrance) return "hidden";
  if (document.documentElement.dataset.motion) return "reset";
  return null;
};

const stopMotionControl = () => teardown?.();

const scriptedMotionRunning = () => isTypewriterRunning() || isResolveRunning();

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
      control.setAttribute("title", LABELS[mode]);
    }
  };

  const settleIfIdle = () => {
    if (running.size === 0 && !scriptedMotionRunning()) setMode("reset");
  };

  const settle = (animation: Animation) => {
    running.delete(animation);
    settleIfIdle();
  };

  const skip = () => {
    document.documentElement.dataset.motion = "skipped";
    finishTypewriter();
    finishResolve();
    setMode("reset");
  };

  const reset = () => {
    forgetVisit(location.pathname);
    void navigate(window.location.href, { history: "replace" });
  };

  const onClick = () => {
    if (controls[0]?.dataset.mode === "reset") reset();
    else skip();
  };

  const onScriptedStart = () => setMode("skip");
  const onScriptedEnd = () => settleIfIdle();

  for (const control of controls) control.addEventListener("click", onClick);
  window.addEventListener(TYPEWRITER_START_EVENT, onScriptedStart);
  window.addEventListener(TYPEWRITER_END_EVENT, onScriptedEnd);
  window.addEventListener(RESOLVE_START_EVENT, onScriptedStart);
  window.addEventListener(RESOLVE_END_EVENT, onScriptedEnd);

  teardown = () => {
    window.clearTimeout(fallback);
    for (const control of controls) control.removeEventListener("click", onClick);
    window.removeEventListener(TYPEWRITER_START_EVENT, onScriptedStart);
    window.removeEventListener(TYPEWRITER_END_EVENT, onScriptedEnd);
    window.removeEventListener(RESOLVE_START_EVENT, onScriptedStart);
    window.removeEventListener(RESOLVE_END_EVENT, onScriptedEnd);
    running.clear();
    activeControls = new Set();
    teardown = null;
  };

  const mode = initialMode();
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
