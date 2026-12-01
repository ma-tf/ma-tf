import type { FlightFrame } from "@features/home/runtime/flight-path";

import { flightFrame } from "@features/home/runtime/flight";
import {
  REST_CAMERA,
  SPHERE_START_ANGLE,
  sphereStrokes,
  swayCamera,
  type Vec3,
} from "@features/home/runtime/sphere-geometry";

type SphereLayer = { groups: SVGGElement[]; paths: SVGPathElement[][] };

const SELECTOR = "svg[data-sphere-grid]";
const LEAVING_SELECTOR = `${SELECTOR} [data-sphere-leaving]`;
const ARRIVING_SELECTOR = `${SELECTOR} [data-sphere-arriving]`;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const ROTATION_PERIOD_MS = 960_000;
const FRAME_MS = 1000 / 15;
const MAX_DELTA_MS = 250;
const TAU = Math.PI * 2;
const AT_CENTRE: Vec3 = [0, 0, 0];

let elapsed = 0;

function findLayer(selector: string): SphereLayer {
  const groups = Array.from(document.querySelectorAll<SVGGElement>(selector));
  return { groups, paths: groups.map((group) => Array.from(group.querySelectorAll("path"))) };
}

function drawLayer({ groups, paths }: SphereLayer, strokes: readonly string[], opacity: number) {
  for (const group of groups) group.setAttribute("opacity", String(opacity));
  for (const layer of paths) {
    layer.forEach((path, i) => {
      const d = strokes[i];
      if (d === undefined) path.removeAttribute("d");
      else path.setAttribute("d", d);
    });
  }
}

const shift = ([x, y, z]: Vec3, [dx, dy, dz]: Vec3): Vec3 => [x + dx, y + dy, z + dz];

export function startSphereGrid() {
  if (!document.querySelector(SELECTOR)) return;
  const leaving = findLayer(LEAVING_SELECTOR);
  const arriving = findLayer(ARRIVING_SELECTOR);
  const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY);

  let raf = 0;
  let previous = 0;
  let pending = 0;
  let flying = false;

  const hideArriving = () => drawLayer(arriving, [], 0);

  const render = (theta: number, sway: Vec3, frame?: FlightFrame) => {
    const strokesSeenFrom = (camera: Vec3) => sphereStrokes(theta, shift(sway, camera));
    drawLayer(
      leaving,
      strokesSeenFrom(frame?.leaving.camera ?? AT_CENTRE),
      frame?.leaving.opacity ?? 1,
    );
    if (frame) drawLayer(arriving, strokesSeenFrom(frame.arriving.camera), frame.arriving.opacity);
  };

  const stop = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };

  const tick = (now: number) => {
    const delta = Math.min(now - previous, MAX_DELTA_MS);
    previous = now;
    elapsed += delta;
    pending += delta;
    const frame = flightFrame();
    const landed = flying && !frame;
    flying = Boolean(frame);
    if (landed) hideArriving();
    if (flying || landed || pending >= FRAME_MS) {
      pending = 0;
      const theta = (SPHERE_START_ANGLE + (elapsed / ROTATION_PERIOD_MS) * TAU) % TAU;
      render(theta, swayCamera(elapsed), frame);
    }
    raf = requestAnimationFrame(tick);
  };

  const sync = () => {
    stop();
    if (reducedMotion.matches) {
      elapsed = 0;
      pending = 0;
      render(SPHERE_START_ANGLE, REST_CAMERA);
      return;
    }
    previous = performance.now();
    pending = FRAME_MS;
    raf = requestAnimationFrame(tick);
  };

  hideArriving();
  sync();
  reducedMotion.addEventListener("change", sync);
  return () => {
    stop();
    reducedMotion.removeEventListener("change", sync);
  };
}
