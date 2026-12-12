import type { StepDelta } from "@features/photography/photograph";
import type { MouseEvent, PointerEvent } from "react";

import { useEffect, useRef, useState } from "react";

const SWIPE_DISTANCE = 50;
const FLICK_DISTANCE = 20;
const FLICK_VELOCITY_PX_PER_MS = 0.3;
const FLICK_WINDOW_MS = 100;
const TAP_SLOP = 15;
const DRAG_CLICK_WINDOW_MS = 500;

const TAPPED = { time: Number.NEGATIVE_INFINITY, dragged: false };

type Sample = { x: number; time: number };

export type SwipeDrag = { offset: number; outcome: "follow" | "step" | "back" };

export const SWIPE_REST: SwipeDrag = { offset: 0, outcome: "back" };

const PRESSED: SwipeDrag = { offset: 0, outcome: "follow" };

type Gesture = {
  x: number;
  y: number;
  samples: Sample[];
  pointers: Set<number>;
  disqualified: boolean;
  sideways: boolean | null;
  followed: number;
};

export function stepTowards(offset: number): StepDelta | null {
  if (offset === 0) return null;
  return offset < 0 ? 1 : -1;
}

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
  const lift = useRef(TAPPED);
  const [drag, setDrag] = useState(SWIPE_REST);

  useEffect(() => {
    if (drag.outcome === "step") setDrag(SWIPE_REST);
  }, [drag]);

  const liftPointer = (event: PointerEvent) => {
    const current = gesture.current;
    if (!current?.pointers.delete(event.pointerId)) return null;
    const { disqualified } = current;
    current.disqualified = true;
    if (current.pointers.size === 0) gesture.current = null;
    setDrag(SWIPE_REST);
    return { ...current, disqualified };
  };

  return {
    content: {
      onPointerDown: (event: PointerEvent) => {
        if (event.pointerType === "mouse") return;
        const current = gesture.current;
        if (!event.isPrimary) {
          current?.pointers.add(event.pointerId);
          if (current) current.disqualified = true;
          setDrag(SWIPE_REST);
          return;
        }
        const target = event.target as Element;
        const started: Gesture = {
          x: event.clientX,
          y: event.clientY,
          samples: [sample(event)],
          pointers: new Set([event.pointerId]),
          disqualified: zoomed || !stage.current?.contains(target),
          sideways: null,
          followed: 0,
        };
        gesture.current = target.closest("button") ? null : started;
        if (gesture.current && !started.disqualified) setDrag(PRESSED);
      },
      onPointerMove: (event: PointerEvent) => {
        const current = gesture.current;
        if (!event.isPrimary || !current?.pointers.has(event.pointerId)) return;
        const since = event.timeStamp - FLICK_WINDOW_MS;
        current.samples = [...current.samples.filter(({ time }) => time >= since), sample(event)];
        const dx = event.clientX - current.x;
        const dy = event.clientY - current.y;
        if (current.sideways === null && Math.hypot(dx, dy) > TAP_SLOP)
          current.sideways = Math.abs(dx) > Math.abs(dy);
        if (current.disqualified || !current.sideways) return;
        current.followed = dx;
        setDrag({ offset: dx, outcome: "follow" });
      },
      onPointerUp: (event: PointerEvent) => {
        const released = liftPointer(event);
        if (!released) return;
        const dx = event.clientX - released.x;
        const dy = event.clientY - released.y;
        lift.current = { time: event.timeStamp, dragged: Math.hypot(dx, dy) > TAP_SLOP };
        const distance = Math.abs(dx);
        if (released.disqualified || distance <= Math.abs(dy)) return;
        const since = event.timeStamp - FLICK_WINDOW_MS;
        const from = released.samples.find(({ time }) => time >= since) ?? sample(event);
        const velocity = (event.clientX - from.x) / Math.max(event.timeStamp - from.time, 1);
        const flicked =
          distance >= FLICK_DISTANCE && velocity * Math.sign(dx) >= FLICK_VELOCITY_PX_PER_MS;
        if (distance < SWIPE_DISTANCE && !flicked) return;
        setDrag({ offset: released.followed, outcome: "step" });
        onStep(dx < 0 ? 1 : -1);
      },
      onPointerCancel: liftPointer,
      onClickCapture: (event: MouseEvent) => {
        const { time, dragged } = lift.current;
        lift.current = TAPPED;
        const recent = event.timeStamp - time < DRAG_CLICK_WINDOW_MS;
        if (dragged && recent && event.detail > 0) event.stopPropagation();
      },
    },
    stage: { ref: stage, "data-zoomed": zoomed ? "" : undefined },
    drag,
    step: (delta: StepDelta) => {
      setDrag(SWIPE_REST);
      onStep(delta);
    },
  };
}
