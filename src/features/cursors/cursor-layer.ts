import type { Position } from "@features/cursors/protocol";

import { type Point, project } from "@features/cursors/anchors";

// Points arrive every 100 ms; a 50 ms time constant covers about 86% of each gap before the next
// lands, so a dot trails its reader by little and never stalls between points.
const TIME_CONSTANT_MS = 50;
const SNAP_PX = 0.5;
const FALLBACK_FRAME_MS = 16;
const MAX_CURSORS = 20;

type Cursor = { dot: HTMLElement; position: Position; current: Point | null; target: Point | null };

type CursorLayer = {
  show(id: string, hue: number, position: Position): void;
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

const settled = ({ current, target }: Cursor) =>
  !current || !target || (current.x === target.x && current.y === target.y);

function draw({ dot, current }: Cursor) {
  if (current) dot.style.transform = `translate(${current.x}px, ${current.y}px)`;
}

function aim(cursor: Cursor, snap: boolean) {
  cursor.target = project(cursor.position);
  cursor.dot.hidden = cursor.target === null;
  if (cursor.target && (snap || !cursor.current)) {
    cursor.current = { ...cursor.target };
    draw(cursor);
  }
}

export function createCursorLayer(host: HTMLElement): CursorLayer {
  const cursors = new Map<string, Cursor>();
  let frame = 0;
  let last = 0;

  const tick = (time: number) => {
    const elapsed = last ? time - last : FALLBACK_FRAME_MS;
    last = time;
    frame = 0;
    for (const cursor of cursors.values()) {
      if (settled(cursor) || !cursor.current || !cursor.target) continue;
      cursor.current = easeToward(cursor.current, cursor.target, elapsed);
      draw(cursor);
    }
    if ([...cursors.values()].some((cursor) => !settled(cursor))) {
      frame = requestAnimationFrame(tick);
    } else {
      last = 0;
    }
  };

  const reproject = () => {
    for (const cursor of cursors.values()) aim(cursor, true);
  };

  const remove = (id: string) => {
    cursors.get(id)?.dot.remove();
    cursors.delete(id);
  };

  const clear = () => {
    for (const { dot } of cursors.values()) dot.remove();
    cursors.clear();
  };

  window.addEventListener("scroll", reproject, { passive: true });
  window.addEventListener("resize", reproject);

  return {
    show(id, hue, position) {
      let cursor = cursors.get(id);
      if (!cursor) {
        if (cursors.size >= MAX_CURSORS) return;
        const dot = document.createElement("span");
        dot.dataset.liveCursor = id;
        dot.style.setProperty("--live-cursor-hue", String(hue));
        host.append(dot);
        cursor = { dot, position, current: null, target: null };
        cursors.set(id, cursor);
      }
      cursor.position = position;
      aim(cursor, false);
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
    },
  };
}
