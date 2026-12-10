import type { StepDelta } from "@features/photography/photograph";
import type { PointerEvent as ReactPointerEvent } from "react";

import { useRef } from "react";

const SWIPE_DISTANCE = 50;
const FLICK_DISTANCE = 20;
const FLICK_VELOCITY = 0.3;
const TAP_SLOP = 15;

type Gesture = { x: number; y: number; time: number; pointers: Set<number>; spoilt: boolean };

export function useSwipeStep(onStep: (delta: StepDelta) => void) {
  const gesture = useRef<Gesture | null>(null);
  const dragged = useRef(false);

  const end = (event: ReactPointerEvent, cancelled: boolean) => {
    const current = gesture.current;
    if (!current?.pointers.delete(event.pointerId)) return;
    const spoilt = current.spoilt || cancelled;
    current.spoilt = true;
    if (current.pointers.size === 0) gesture.current = null;
    if (cancelled) return;
    const dx = event.clientX - current.x;
    const dy = event.clientY - current.y;
    if (Math.hypot(dx, dy) > TAP_SLOP) dragged.current = true;
    if (spoilt || Math.abs(dx) <= Math.abs(dy)) return;
    const speed = Math.abs(dx) / Math.max(event.timeStamp - current.time, 1);
    const flick = Math.abs(dx) >= FLICK_DISTANCE && speed >= FLICK_VELOCITY;
    if (Math.abs(dx) >= SWIPE_DISTANCE || flick) onStep(dx < 0 ? 1 : -1);
  };

  return {
    forget: () => {
      dragged.current = false;
    },
    stage: {
      onPointerDown: (event: ReactPointerEvent) => {
        if (event.pointerType === "mouse") return;
        if (!event.isPrimary) {
          gesture.current?.pointers.add(event.pointerId);
          if (gesture.current) gesture.current.spoilt = true;
          return;
        }
        gesture.current = null;
        if ((event.target as Element).closest("button")) return;
        gesture.current = {
          x: event.clientX,
          y: event.clientY,
          time: event.timeStamp,
          pointers: new Set([event.pointerId]),
          spoilt: false,
        };
      },
      onPointerUp: (event: ReactPointerEvent) => end(event, false),
      onPointerCancel: (event: ReactPointerEvent) => end(event, true),
    },
    consumeDrag: () => {
      const consumed = dragged.current;
      dragged.current = false;
      return consumed;
    },
  };
}
