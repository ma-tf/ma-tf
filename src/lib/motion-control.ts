import { startEntrancePhase, type EntrancePhase } from "@lib/client/entrance";

const CONTROL_SELECTOR = "[data-motion-control]";
const LONG_PRESS_MS = 500;
const LONG_PRESS_SLOP_PX = 10;
const RELEASE_CLICK_WINDOW_MS = 100;

type MotionMode = "skip" | "reset" | "hidden";

export const MODES: Record<EntrancePhase, MotionMode> = {
  waiting: "skip",
  running: "skip",
  finished: "reset",
  skipped: "reset",
  revisit: "reset",
  declined: "hidden",
  none: "hidden",
};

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
  let mode: MotionMode = "hidden";

  const entrance = startEntrancePhase((phase) => {
    mode = MODES[phase];
    for (const control of controls) {
      control.dataset.mode = mode;
      control.dataset.sfx = mode === "reset" ? "click hover focus" : "click";
      if (mode === "hidden") continue;
      control.setAttribute("aria-label", LABELS[mode]);
      control.setAttribute("title", TITLES[mode]);
    }
  });

  let pressTimer = 0;
  let pressOrigin: { x: number; y: number } | null = null;

  const cancelPress = () => {
    window.clearTimeout(pressTimer);
    pressOrigin = null;
  };

  const onPointerDown = (event: PointerEvent) => {
    cancelPress();
    swallowReleaseClick = false;
    if (event.pointerType !== "touch" || mode !== "reset") return;
    pressOrigin = { x: event.clientX, y: event.clientY };
    pressTimer = window.setTimeout(() => {
      pressOrigin = null;
      if (mode !== "reset") return;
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
      entrance.replay(true);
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
    if (mode === "reset") entrance.replay(event.shiftKey);
    else if (mode === "skip") entrance.skip();
  };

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

  teardown = () => {
    cancelPress();
    listenerScope.abort();
    entrance.stop();
    activeControls = new Set();
    teardown = null;
  };

  return stopMotionControl;
}
