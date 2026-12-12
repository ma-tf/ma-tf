import type { Position } from "@features/cursors/protocol";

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

type Cursor = { dot: HTMLElement; position: Position; current: Point | null; target: Point | null };

type Aim = "snap" | "ease" | "follow";

type Arrival = { fade?: boolean };

type CursorLayer = {
  show(id: string, position: Position, arrival?: Arrival): void;
  remove(id: string): void;
  clear(): void;
  dispose(): void;
};

export function easeToward(current: Point, target: Point, elapsedMs: number): Point {
  const share = 1 - Math.exp(-elapsedMs / TIME_CONSTANT_MS);
  const x = current.x + (target.x - current.x) * share;
  const y = current.y + (target.y - current.y) * share;
  return Math.hypot(target.x - x, target.y - y) < SNAP_PX ? { ...target } : { x, y };
}

const samePoint = (a: Point | null, b: Point | null) => a?.x === b?.x && a?.y === b?.y;

const settled = ({ current, target }: Cursor) => !current || !target || samePoint(current, target);

function draw({ dot, current }: Cursor) {
  if (current) dot.style.transform = `translate(${current.x}px, ${current.y}px)`;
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

export function createCursorLayer(host: HTMLElement): CursorLayer {
  const cursors = new Map<string, Cursor>();
  const leaving = new Set<HTMLElement>();
  const easing =
    getComputedStyle(host).getPropertyValue("--ease-out-expo").trim() || FALLBACK_EASING;
  let frame = 0;
  let last = 0;
  let quiet = 0;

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

  const remove = (id: string) => {
    const dot = cursors.get(id)?.dot;
    cursors.delete(id);
    if (!dot) return;
    leaving.add(dot);
    // Start from the dot's current opacity, so a reader who leaves mid fade-in does not flash.
    const from = Number.parseFloat(getComputedStyle(dot).opacity);
    fade(dot, [Number.isNaN(from) ? 1 : from, 0], FADE_OUT_MS).onfinish = () => {
      leaving.delete(dot);
      dot.remove();
    };
  };

  const clear = () => {
    for (const dot of [...leaving, ...[...cursors.values()].map((cursor) => cursor.dot)]) {
      dot.remove();
    }
    leaving.clear();
    cursors.clear();
  };

  window.addEventListener("scroll", reproject, { passive: true });
  window.addEventListener("resize", reproject);
  window.addEventListener("pointermove", wake, { passive: true });

  return {
    show(id, position, { fade: arriving = true } = {}) {
      let cursor = cursors.get(id);
      if (!cursor) {
        if (cursors.size >= MAX_CURSORS) return;
        const dot = document.createElement("span");
        dot.dataset.liveCursor = id;
        host.append(dot);
        if (arriving) fade(dot, [0, 1], FADE_IN_MS);
        cursor = { dot, position, current: null, target: null };
        cursors.set(id, cursor);
      }
      cursor.position = position;
      aim(cursor, "ease");
      if (!frame && !settled(cursor)) frame = requestAnimationFrame(tick);
    },
    remove,
    clear,
    dispose() {
      cancelAnimationFrame(frame);
      frame = 0;
      clear();
      window.removeEventListener("scroll", reproject);
      window.removeEventListener("resize", reproject);
      window.removeEventListener("pointermove", wake);
    },
  };
}
