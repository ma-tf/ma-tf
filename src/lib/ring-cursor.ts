import { REDUCED_MOTION_QUERY } from "@lib/client/reduced-motion";
import { BEFORE_SWAP_EVENT } from "@lib/page-lifecycle";
import { proseAt, ringCursorStateAt, type RingCursorState } from "@lib/ring-cursor-state";

const FINE_QUERY = "(pointer: fine)";
const HOST_SELECTOR = "[data-ring-cursor]";
const STIFFNESS = 0.16;
const DAMPING = 0.7;

const RING_SIZES: Record<RingCursorState, { width: number; height: number }> = {
  default: { width: 20, height: 20 },
  pointer: { width: 36, height: 36 },
  text: { width: 12, height: 20 },
  disabled: { width: 24, height: 24 },
};

const BOX_KEYS = ["x", "y", "width", "height"] as const;

type Box = Record<(typeof BOX_KEYS)[number], number>;

export function stepSpring(value: number, velocity: number, target: number): [number, number] {
  const next = (velocity + (target - value) * STIFFNESS) * DAMPING;
  return [value + next, next];
}

export function startRingCursor(): () => void {
  const host = document.querySelector<HTMLElement>(HOST_SELECTOR);
  if (!host || host.hasChildNodes() || !matchMedia(FINE_QUERY).matches) return () => undefined;
  const reduced = matchMedia(REDUCED_MOTION_QUERY);
  const root = document.documentElement;
  const ring = document.createElement("div");
  ring.dataset.ringCursorRing = "";
  const dot = document.createElement("div");
  dot.dataset.ringCursorDot = "";
  host.append(ring, dot);
  host.dataset.state = "default";
  root.dataset.cursor = "ring";

  const pointer = { x: 0, y: 0 };
  const box: Box = { x: 0, y: 0, ...RING_SIZES.default };
  const velocity: Box = { x: 0, y: 0, width: 0, height: 0 };
  let frame = 0;
  let snap = true;

  const overProse = () => proseAt(pointer);

  const render = () => {
    const state = ringCursorStateAt(document.elementFromPoint(pointer.x, pointer.y), overProse);
    if (host.dataset.state !== state) host.dataset.state = state;
    const goal: Box = { ...pointer, ...RING_SIZES[state] };
    const instant = snap || reduced.matches;
    snap = false;
    for (const key of BOX_KEYS) {
      if (instant) {
        box[key] = goal[key];
        velocity[key] = 0;
      } else {
        [box[key], velocity[key]] = stepSpring(box[key], velocity[key], goal[key]);
      }
    }
    ring.style.width = `${box.width}px`;
    ring.style.height = `${box.height}px`;
    ring.style.transform = `translate3d(${box.x - box.width / 2}px, ${box.y - box.height / 2}px, 0)`;
    dot.style.transform = `translate3d(${pointer.x}px, ${pointer.y}px, 0)`;
    frame = requestAnimationFrame(render);
  };

  const track = (event: PointerEvent) => {
    if (event.pointerType === "touch") return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    if (frame) return;
    snap = true;
    host.dataset.visible = "";
    frame = requestAnimationFrame(render);
  };

  const hide = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    delete host.dataset.visible;
  };

  const leave = (event: MouseEvent) => {
    if (!event.relatedTarget) hide();
  };

  const carry = (event: Event) => {
    (event as Event & { newDocument: Document }).newDocument.documentElement.dataset.cursor =
      "ring";
  };

  document.addEventListener("pointermove", track, { passive: true });
  document.addEventListener("pointerdown", track, { passive: true });
  document.addEventListener("mouseout", leave);
  document.addEventListener(BEFORE_SWAP_EVENT, carry);
  window.addEventListener("blur", hide);

  return () => {
    hide();
    document.removeEventListener("pointermove", track);
    document.removeEventListener("pointerdown", track);
    document.removeEventListener("mouseout", leave);
    document.removeEventListener(BEFORE_SWAP_EVENT, carry);
    window.removeEventListener("blur", hide);
    host.replaceChildren();
    delete host.dataset.state;
    delete root.dataset.cursor;
  };
}
