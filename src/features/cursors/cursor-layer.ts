import type { Passage, PeerEntry, Position } from "@features/cursors/protocol";
import type { LeavingCard } from "@features/home/runtime/flight";

import { type Point, project } from "@features/cursors/anchors";

// Points arrive every 100 ms; a 50 ms time constant covers about 86% of each gap before the next
// lands, so a dot trails its reader by little and never stalls between points.
const TIME_CONSTANT_MS = 50;
const SNAP_PX = 0.5;
const FALLBACK_FRAME_MS = 16;
const MAX_CURSORS = 20;
// The reader's pointer parallax starts on the frame after the pointer event, so allow one still
// frame before deciding the anchors have stopped.
const QUIET_FRAMES = 2;
const FADE_IN_MS = 150;
const FADE_OUT_MS = 200;
const FALLBACK_EASING = "ease-out";
const PASSAGE_MS = 450;
const DEEPER_SCALE = 0.2;
const BACK_SCALE = 3;
const EDGE_CLEARANCE_PX = 12;
const RIDE_FADE_SHARE = 0.3;

export type View = { x: number; y: number; focal: number; width: number; height: number };

type Card = (time: number) => LeavingCard | undefined;

type Cursor = { dot: HTMLElement; position: Position; current: Point | null; target: Point | null };

type Aim = "snap" | "ease" | "follow";

type Arrival = { fade?: boolean };

type Offset = { x: number; y: number; scale: number; opacity: number };

type CursorLayer = {
  show(id: string, position: Position, arrival?: Arrival): void;
  remove(id: string): void;
  depart(id: string, passage: Passage): void;
  snapshot(entries: readonly PeerEntry[]): void;
  expect(id: string, passage: Passage): void;
  ride(card: Card): void;
  clear(): void;
  dispose(): void;
};

export function easeToward(current: Point, target: Point, elapsedMs: number): Point {
  const share = 1 - Math.exp(-elapsedMs / TIME_CONSTANT_MS);
  const x = current.x + (target.x - current.x) * share;
  const y = current.y + (target.y - current.y) * share;
  return Math.hypot(target.x - x, target.y - y) < SNAP_PX ? { ...target } : { x, y };
}

export function passageOffset([kind, x, y]: Passage, from: Point, view: View): Offset {
  if (kind === "deeper" || kind === "back") {
    const scale = kind === "deeper" ? DEEPER_SCALE : BACK_SCALE;
    const vanish = { x: view.x + view.focal * x, y: view.y - view.focal * y };
    return {
      x: (vanish.x - from.x) * (1 - scale),
      y: (vanish.y - from.y) * (1 - scale),
      scale,
      opacity: 0,
    };
  }
  const length = Math.hypot(x, y) || 1;
  const heading = { x: x / length, y: 0 - y / length };
  const reach = (start: number, step: number, size: number) => {
    if (step === 0) return Infinity;
    const edge = step > 0 ? size + EDGE_CLEARANCE_PX : -EDGE_CLEARANCE_PX;
    return (edge - start) / step;
  };
  const nearest = Math.min(
    reach(from.x, heading.x, view.width),
    reach(from.y, heading.y, view.height),
  );
  const distance = Number.isFinite(nearest) ? Math.max(0, nearest) : 0;
  return { x: heading.x * distance, y: heading.y * distance, scale: 1, opacity: 1 };
}

export function ridePoint(from: Point, card: LeavingCard): Point {
  return {
    x: card.origin.x + card.x + (from.x - card.origin.x) * card.scale,
    y: card.origin.y + card.y + (from.y - card.origin.y) * card.scale,
  };
}

const REST: Offset = { x: 0, y: 0, scale: 1, opacity: 1 };

const offsetFrame = ({ x, y, scale, opacity }: Offset): Keyframe => ({
  transform: `translate(${x}px, ${y}px) scale(${scale})`,
  opacity,
});

const samePoint = (a: Point | null, b: Point | null) => a?.x === b?.x && a?.y === b?.y;

const settled = ({ current, target }: Cursor) => !current || !target || samePoint(current, target);

const place = (dot: HTMLElement, { x, y }: Point) => {
  dot.style.translate = `${x}px ${y}px`;
};

function draw({ dot, current }: Cursor) {
  if (current) place(dot, current);
}

// "follow" carries the dot along with an anchor that moved under it, keeping any easing in flight.
function aim(cursor: Cursor, how: Aim): boolean {
  const previous = cursor.target;
  const next = project(cursor.position);
  cursor.target = next;
  cursor.dot.hidden = next === null;
  const moved = !samePoint(next, previous);
  if (!next) return moved;
  if (how === "snap" || !cursor.current) {
    cursor.current = { ...next };
  } else if (how === "follow" && previous && moved) {
    cursor.current = {
      x: cursor.current.x + next.x - previous.x,
      y: cursor.current.y + next.y - previous.y,
    };
  } else {
    return moved;
  }
  draw(cursor);
  return moved;
}

export function createCursorLayer(host: HTMLElement, view: () => View): CursorLayer {
  const cursors = new Map<string, Cursor>();
  const expected = new Map<string, Passage>();
  const leaving = new Set<HTMLElement>();
  const easing =
    getComputedStyle(host).getPropertyValue("--ease-out-expo").trim() || FALLBACK_EASING;
  let frame = 0;
  let last = 0;
  let quiet = 0;
  let riding: { container: HTMLElement; frame: number } | null = null;

  const tick = (time: number) => {
    const elapsed = last ? time - last : FALLBACK_FRAME_MS;
    last = time;
    frame = 0;
    const moved = [...cursors.values()]
      .map((cursor) => {
        const shifted = aim(cursor, "follow");
        const { current, target } = cursor;
        if (current && target && !samePoint(current, target)) {
          cursor.current = easeToward(current, target, elapsed);
          draw(cursor);
        }
        return shifted;
      })
      .some(Boolean);
    quiet = moved ? 0 : quiet + 1;
    if (quiet < QUIET_FRAMES || ![...cursors.values()].every(settled)) {
      frame = requestAnimationFrame(tick);
    } else {
      last = 0;
    }
  };

  const wake = () => {
    quiet = 0;
    if (!frame && cursors.size > 0) frame = requestAnimationFrame(tick);
  };

  const reproject = () => {
    for (const cursor of cursors.values()) aim(cursor, "snap");
  };

  const fade = (dot: HTMLElement, opacity: number[], duration: number) =>
    dot.animate(
      opacity.map((value) => ({ opacity: value })),
      { duration, easing },
    );

  const settle = (dot: HTMLElement) => {
    for (const animation of dot.getAnimations()) animation.cancel();
  };

  const retire = (dot: HTMLElement, animation: Animation) => {
    leaving.add(dot);
    animation.onfinish = () => {
      leaving.delete(dot);
      dot.remove();
    };
  };

  const remove = (id: string) => {
    expected.delete(id);
    const dot = cursors.get(id)?.dot;
    cursors.delete(id);
    if (!dot) return;
    // Start from the dot's current opacity, so a reader who leaves mid fade-in does not flash.
    const opacity = Number.parseFloat(getComputedStyle(dot).opacity);
    retire(dot, fade(dot, [Number.isNaN(opacity) ? 1 : opacity, 0], FADE_OUT_MS));
  };

  const take = (id: string) => {
    const cursor = cursors.get(id);
    if (!cursor) return null;
    cursors.delete(id);
    if (cursor.current && !cursor.dot.hidden) return { dot: cursor.dot, from: cursor.current };
    cursor.dot.remove();
    return null;
  };

  const depart = (id: string, passage: Passage) => {
    const taken = take(id);
    if (!taken) return;
    settle(taken.dot);
    const end = passageOffset(passage, taken.from, view());
    retire(
      taken.dot,
      taken.dot.animate([offsetFrame(REST), offsetFrame(end)], {
        duration: PASSAGE_MS,
        easing,
        fill: "forwards",
      }),
    );
  };

  const enter = (cursor: Cursor, { fade: fading = true }: Arrival) => {
    const passage = expected.get(cursor.dot.dataset.liveCursor ?? "");
    expected.delete(cursor.dot.dataset.liveCursor ?? "");
    if (riding) {
      cursor.dot.style.opacity = "0";
    } else if (passage && cursor.current) {
      const start = passageOffset(passage, cursor.current, view());
      cursor.dot.animate([offsetFrame(start), offsetFrame(REST)], { duration: PASSAGE_MS, easing });
    } else if (fading) {
      fade(cursor.dot, [0, 1], FADE_IN_MS);
    }
  };

  const dropLeaving = () => {
    for (const dot of leaving) dot.remove();
    leaving.clear();
  };

  const clear = () => {
    expected.clear();
    dropLeaving();
    for (const { dot } of cursors.values()) dot.remove();
    cursors.clear();
  };

  const endRide = () => {
    if (!riding) return;
    cancelAnimationFrame(riding.frame);
    riding.container.remove();
    riding = null;
    for (const cursor of cursors.values()) {
      if (cursor.dot.style.opacity !== "0") continue;
      cursor.dot.style.opacity = "";
      enter(cursor, {});
    }
  };

  const ride = (card: Card) => {
    endRide();
    dropLeaving();
    const container = document.createElement("div");
    container.dataset.cursorRide = "";
    host.append(container);
    const riders = [...cursors.keys()].flatMap((id) => {
      const taken = take(id);
      if (!taken) return [];
      settle(taken.dot);
      container.append(taken.dot);
      return [taken];
    });
    const step = (time: number) => {
      const pose = card(time);
      if (!pose) return endRide();
      const opacity = pose.opacity * Math.max(0, 1 - pose.t / RIDE_FADE_SHARE);
      for (const { dot, from } of riders) {
        place(dot, ridePoint(from, pose));
        dot.style.transform = `scale(${pose.scale})`;
        dot.style.opacity = `${opacity}`;
      }
      if (riding) riding.frame = requestAnimationFrame(step);
    };
    riding = { container, frame: requestAnimationFrame(step) };
  };

  window.addEventListener("scroll", reproject, { passive: true });
  window.addEventListener("resize", reproject);
  window.addEventListener("pointermove", wake, { passive: true });

  const layer: CursorLayer = {
    show(id, position, arrival = {}) {
      let cursor = cursors.get(id);
      if (!cursor) {
        if (cursors.size >= MAX_CURSORS) return;
        const dot = document.createElement("span");
        dot.dataset.liveCursor = id;
        host.append(dot);
        cursor = { dot, position, current: null, target: null };
        cursors.set(id, cursor);
        aim(cursor, "ease");
        enter(cursor, arrival);
      }
      cursor.position = position;
      aim(cursor, "ease");
      if (!frame && !settled(cursor)) frame = requestAnimationFrame(tick);
    },
    snapshot(entries) {
      for (const [id, anchor, x, y] of entries) layer.show(id, { anchor, x, y }, { fade: false });
    },
    expect(id, passage) {
      if (!cursors.has(id) && expected.size < MAX_CURSORS) expected.set(id, passage);
    },
    remove,
    depart,
    ride,
    clear,
    dispose() {
      cancelAnimationFrame(frame);
      frame = 0;
      endRide();
      clear();
      window.removeEventListener("scroll", reproject);
      window.removeEventListener("resize", reproject);
      window.removeEventListener("pointermove", wake);
    },
  };
  return layer;
}
