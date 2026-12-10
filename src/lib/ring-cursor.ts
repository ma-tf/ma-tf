import { REDUCED_MOTION_QUERY } from "@lib/client/reduced-motion";
import { proseAt, ringCursorStateAt, type RingCursorState } from "@lib/ring-cursor-state";
import { markRingCursor } from "@lib/root-state";

const FINE_QUERY = "(pointer: fine)";
const HOST_SELECTOR = "[data-ring-cursor]";
const VIEW_TRANSITION_SELECTOR = ":active-view-transition";
const STIFFNESS = 0.16;
const DAMPING = 0.7;
const PROSE_RECHECK_FRAMES = 12;

const RING_SIZES: Record<RingCursorState, { width: number; height: number }> = {
  default: { width: 20, height: 20 },
  pointer: { width: 36, height: 36 },
  text: { width: 12, height: 20 },
  disabled: { width: 24, height: 24 },
};

const BOX_KEYS = ["x", "y", "width", "height"] as const;

type Box = Record<(typeof BOX_KEYS)[number], number>;

const started = new WeakSet<HTMLElement>();

export function stepSpring(value: number, velocity: number, target: number): [number, number] {
  const next = (velocity + (target - value) * STIFFNESS) * DAMPING;
  return [value + next, next];
}

export function springBox(box: Box, velocity: Box, goal: Box, instant: boolean): void {
  for (const key of BOX_KEYS) {
    if (instant) {
      box[key] = goal[key];
      velocity[key] = 0;
    } else {
      [box[key], velocity[key]] = stepSpring(box[key], velocity[key], goal[key]);
    }
  }
}

export function drawRingCursor(host: HTMLElement, fail: () => void): () => void {
  const reduced = matchMedia(REDUCED_MOTION_QUERY);
  const root = document.documentElement;
  const watchesTransitions =
    globalThis.CSS?.supports?.(`selector(${VIEW_TRANSITION_SELECTOR})`) ?? false;
  const ring = document.createElement("div");
  ring.dataset.ringCursorRing = "";
  const dot = document.createElement("div");
  dot.dataset.ringCursorDot = "";
  host.append(ring, dot);
  host.dataset.state = "default";
  markRingCursor(true);

  const pointer = { x: 0, y: 0 };
  const box: Box = { x: 0, y: 0, ...RING_SIZES.default };
  const velocity: Box = { x: 0, y: 0, width: 0, height: 0 };
  const prose = { target: null as Element | null, over: false, stale: true, age: 0 };
  let frame = 0;
  let snap = true;

  const overProse = (target: Element) => {
    if (prose.stale || prose.target !== target || prose.age >= PROSE_RECHECK_FRAMES) {
      prose.over = proseAt(pointer);
      prose.target = target;
      prose.stale = false;
      prose.age = 0;
    }
    return prose.over;
  };

  const hide = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    delete host.dataset.visible;
  };

  const render = () => {
    try {
      const target = document.elementFromPoint(pointer.x, pointer.y);
      if (target?.localName === "iframe") {
        hide();
        return;
      }
      frame = requestAnimationFrame(render);
      prose.age += 1;
      const state =
        watchesTransitions && root.matches(VIEW_TRANSITION_SELECTOR)
          ? (host.dataset.state as RingCursorState)
          : ringCursorStateAt(target, overProse);
      if (host.dataset.state !== state) host.dataset.state = state;
      const goal: Box = { ...pointer, ...RING_SIZES[state] };
      springBox(box, velocity, goal, snap || reduced.matches);
      snap = false;
      ring.style.width = `${box.width}px`;
      ring.style.height = `${box.height}px`;
      ring.style.transform = `translate3d(${box.x - box.width / 2}px, ${box.y - box.height / 2}px, 0)`;
      dot.style.transform = `translate3d(${pointer.x}px, ${pointer.y}px, 0)`;
    } catch (error) {
      fail();
      throw error;
    }
  };

  const track = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    prose.stale = true;
    if (frame) return;
    snap = true;
    host.dataset.visible = "";
    frame = requestAnimationFrame(render);
  };

  const leave = (event: MouseEvent) => {
    const next = event.relatedTarget;
    if (!next || (next instanceof Element && next.localName === "iframe")) hide();
  };

  const rescroll = () => {
    prose.stale = true;
  };

  document.addEventListener("pointermove", track, { passive: true });
  document.addEventListener("pointerdown", track, { passive: true });
  document.addEventListener("mouseout", leave);
  document.addEventListener("scroll", rescroll, { capture: true, passive: true });
  window.addEventListener("blur", hide);

  return () => {
    hide();
    document.removeEventListener("pointermove", track);
    document.removeEventListener("pointerdown", track);
    document.removeEventListener("mouseout", leave);
    document.removeEventListener("scroll", rescroll, { capture: true });
    window.removeEventListener("blur", hide);
    host.replaceChildren();
    delete host.dataset.state;
    markRingCursor(false);
  };
}

export function startRingCursor(): () => void {
  const host = document.querySelector<HTMLElement>(HOST_SELECTOR);
  if (!host || started.has(host)) return () => undefined;
  started.add(host);
  const fine = matchMedia(FINE_QUERY);
  let erase: (() => void) | undefined;

  const sync = () => {
    erase?.();
    erase = fine.matches ? drawRingCursor(host, stop) : undefined;
  };

  function stop() {
    fine.removeEventListener("change", sync);
    erase?.();
    erase = undefined;
    started.delete(host as HTMLElement);
  }

  fine.addEventListener("change", sync);
  sync();
  return stop;
}
