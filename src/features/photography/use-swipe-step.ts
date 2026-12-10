import type { StepDelta } from "@features/photography/photograph";
import type { MouseEvent, PointerEvent } from "react";

import { useEffect, useRef, useState } from "react";

const SWIPE_DISTANCE = 50;
const FLICK_DISTANCE = 20;
const FLICK_VELOCITY = 0.3;
const FLICK_WINDOW = 100;
const TAP_SLOP = 15;

type Sample = { x: number; time: number };

type Gesture = {
  x: number;
  y: number;
  samples: Sample[];
  pointers: Set<number>;
  disqualified: boolean;
};

function sample(event: PointerEvent): Sample {
  return { x: event.clientX, time: event.timeStamp };
}

function useZoomed() {
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const measure = () => setZoomed(viewport.scale > 1);
    measure();
    viewport.addEventListener("resize", measure);
    return () => viewport.removeEventListener("resize", measure);
  }, []);

  return zoomed;
}

export function useSwipeStep(onStep: (delta: StepDelta) => void) {
  const zoomed = useZoomed();
  const stage = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const dragged = useRef(false);

  const release = (event: PointerEvent) => {
    const current = gesture.current;
    if (!current?.pointers.delete(event.pointerId)) return null;
    const { disqualified } = current;
    current.disqualified = true;
    if (current.pointers.size === 0) gesture.current = null;
    const dx = event.clientX - current.x;
    const dy = event.clientY - current.y;
    if (Math.hypot(dx, dy) > TAP_SLOP) dragged.current = true;
    return { ...current, disqualified, dx, dy };
  };

  return {
    content: {
      onPointerDown: (event: PointerEvent) => {
        dragged.current = false;
        if (event.pointerType === "mouse") return;
        const current = gesture.current;
        if (!event.isPrimary) {
          current?.pointers.add(event.pointerId);
          if (current) current.disqualified = true;
          return;
        }
        const target = event.target as Element;
        gesture.current = target.closest("button")
          ? null
          : {
              x: event.clientX,
              y: event.clientY,
              samples: [sample(event)],
              pointers: new Set([event.pointerId]),
              disqualified: zoomed || !stage.current?.contains(target),
            };
      },
      onPointerMove: (event: PointerEvent) => {
        const current = gesture.current;
        if (event.isPrimary && current?.pointers.has(event.pointerId))
          current.samples.push(sample(event));
      },
      onPointerUp: (event: PointerEvent) => {
        const released = release(event);
        if (!released) return;
        const { dx, dy } = released;
        const distance = Math.abs(dx);
        if (released.disqualified || distance <= Math.abs(dy)) return;
        const since = event.timeStamp - FLICK_WINDOW;
        const from = released.samples.find(({ time }) => time >= since) ?? sample(event);
        const speed = Math.abs(event.clientX - from.x) / Math.max(event.timeStamp - from.time, 1);
        const flicked = distance >= FLICK_DISTANCE && speed >= FLICK_VELOCITY;
        if (distance >= SWIPE_DISTANCE || flicked) onStep(dx < 0 ? 1 : -1);
      },
      onPointerCancel: release,
      onClickCapture: (event: MouseEvent) => {
        const suppressed = dragged.current;
        dragged.current = false;
        if (suppressed && event.detail > 0) event.stopPropagation();
      },
    },
    stage: { ref: stage, "data-zoomed": zoomed ? "" : undefined },
  };
}
