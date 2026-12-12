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
const SCATTER_MS = 300;
const SCATTER_PX = 160;
const FLY_OFF_MS = 300;
const EDGE_CLEARANCE_PX = 12;

type Cursor = { dot: HTMLElement; position: Position; current: Point | null; target: Point | null };

type Aim = "snap" | "ease" | "follow";

type Arrival = { fade?: boolean };

type CursorLayer = {
  show(id: string, position: Position, arrival?: Arrival): void;
  remove(id: string): void;
  flyOff(id: string): void;
  scatter(origin: Point): void;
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

const translate = ({ x, y }: Point) => `translate(${x}px, ${y}px)`;

function draw({ dot, current }: Cursor) {
  if (current) dot.style.transform = translate(current);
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
  const scattering = new Set<HTMLElement>();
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

  const opacityOf = (dot: HTMLElement) => {
    const value = Number.parseFloat(getComputedStyle(dot).opacity);
    return Number.isNaN(value) ? 1 : value;
  };

  const remove = (id: string) => {
    const dot = cursors.get(id)?.dot;
    cursors.delete(id);
    if (!dot) return;
    leaving.add(dot);
    // Start from the dot's current opacity, so a reader who leaves mid fade-in does not flash.
    fade(dot, [opacityOf(dot), 0], FADE_OUT_MS).onfinish = () => {
      leaving.delete(dot);
      dot.remove();
    };
  };

  const fly = (
    dot: HTMLElement,
    path: [from: Point, to: Point],
    duration: number,
    pool: Set<HTMLElement>,
  ) => {
    pool.add(dot);
    dot.animate(
      path.map((point) => ({ transform: translate(point) })),
      {
        duration,
        easing,
        fill: "forwards",
      },
    ).onfinish = () => {
      pool.delete(dot);
      dot.remove();
    };
  };

  const take = (id: string) => {
    const cursor = cursors.get(id);
    if (!cursor) return null;
    cursors.delete(id);
    if (cursor.current && !cursor.dot.hidden) return { dot: cursor.dot, from: cursor.current };
    cursor.dot.remove();
    return null;
  };

  const flyOff = (id: string) => {
    const taken = take(id);
    if (!taken) return;
    const { x, y } = taken.from;
    const { innerWidth: width, innerHeight: height } = window;
    const exits = [
      { gap: x, to: { x: -EDGE_CLEARANCE_PX, y } },
      { gap: width - x, to: { x: width + EDGE_CLEARANCE_PX, y } },
      { gap: y, to: { x, y: -EDGE_CLEARANCE_PX } },
      { gap: height - y, to: { x, y: height + EDGE_CLEARANCE_PX } },
    ];
    const nearest = exits.reduce((best, exit) => (exit.gap < best.gap ? exit : best));
    fly(taken.dot, [taken.from, nearest.to], FLY_OFF_MS, leaving);
  };

  const scatter = (origin: Point) => {
    for (const id of cursors.keys()) {
      const taken = take(id);
      if (!taken) continue;
      const { dot, from } = taken;
      const angle =
        from.x === origin.x && from.y === origin.y
          ? Math.random() * 2 * Math.PI
          : Math.atan2(from.y - origin.y, from.x - origin.x);
      const to = {
        x: from.x + Math.cos(angle) * SCATTER_PX,
        y: from.y + Math.sin(angle) * SCATTER_PX,
      };
      const opacity = opacityOf(dot);
      fly(dot, [from, to], SCATTER_MS, scattering);
      dot.animate([{ opacity }, { opacity: 0 }], { duration: SCATTER_MS, fill: "forwards" });
    }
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
    flyOff,
    scatter,
    clear,
    dispose() {
      cancelAnimationFrame(frame);
      frame = 0;
      clear();
      for (const dot of scattering) dot.remove();
      scattering.clear();
      window.removeEventListener("scroll", reproject);
      window.removeEventListener("resize", reproject);
      window.removeEventListener("pointermove", wake);
    },
  };
}
