import type { Vec3 } from "@features/home/runtime/sphere-geometry";

import {
  depthRoute,
  lateralRoute,
  sectionCentre,
  sidewaysSpacing,
  type FlightRoute,
  type Viewport,
} from "@features/home/runtime/flight-path";
import { placeOf, type Place } from "@lib/page-inventory";

const HOMEPAGE: Place = { kind: "homepage" };

function samePlace(a: Place, b: Place): boolean {
  switch (a.kind) {
    case "homepage":
      return b.kind === "homepage";
    case "section":
      return b.kind === "section" && a.turn === b.turn && a.depth === b.depth;
    case "row":
      return b.kind === "row" && a.slot === b.slot;
  }
}

function lineOf(place: Place): Place[] {
  switch (place.kind) {
    case "homepage":
      return [place];
    case "section":
      return place.depth === 1 ? [place, ...lineOf({ ...place, depth: 0 })] : [place, HOMEPAGE];
    case "row":
      return Math.abs(place.slot) === 1
        ? [place, HOMEPAGE]
        : [place, ...lineOf({ kind: "row", slot: place.slot - Math.sign(place.slot) })];
  }
}

const descends = (parent: Place, child: Place) =>
  child.kind === "section" &&
  (parent.kind === "homepage" ||
    (parent.kind === "section" &&
      parent.turn === child.turn &&
      parent.depth === 0 &&
      child.depth === 1));

function placeCentre(place: Place, viewport: Viewport): Vec3 {
  switch (place.kind) {
    case "homepage":
      return [0, 0, 0];
    case "row":
      return [place.slot * sidewaysSpacing(viewport), 0, 0];
    case "section":
      return sectionCentre(place.turn, place.depth);
  }
}

export function planBetween(
  from: Place,
  to: Place,
  viewport: Viewport,
  seed = 0,
): FlightRoute | undefined {
  if (samePlace(from, to)) return undefined;
  const fromLine = lineOf(from);
  const toLine = lineOf(to);
  const pan = from.kind === "section" && to.kind === "section" && from.turn !== to.turn;
  const junction = fromLine.findIndex((place) => toLine.some((other) => samePlace(place, other)));
  const junctionPlace = fromLine[junction] ?? to;
  const junctionOnToLine = toLine.findIndex((place) => samePlace(place, junctionPlace));
  const viaJunction = [
    ...fromLine.slice(1, junction + 1),
    ...toLine.slice(0, junctionOnToLine).reverse(),
  ];
  const waypoints = pan
    ? [...fromLine.slice(1, -1), ...toLine.slice(1, -1).reverse()]
    : viaJunction.slice(0, -1);
  const start = placeCentre(from, viewport);
  const relative = (place: Place): Vec3 => {
    const [x, y, z] = placeCentre(place, viewport);
    return [x - start[0], y - start[1], z - start[2]];
  };
  const offset = relative(to);
  const passing = waypoints.map(relative);
  if (descends(from, to) || descends(to, from)) return depthRoute(offset, passing, seed, viewport);
  const heading = pan ? "pan" : offset[0] > 0 ? "right" : "left";
  return lateralRoute(heading, [...passing, offset], viewport, seed);
}

export function planFlight(
  fromPath: string,
  toPath: string,
  viewport: Viewport,
): FlightRoute | undefined {
  const from = placeOf(fromPath);
  const to = placeOf(toPath);
  if (!from || !to) return undefined;
  // Seeded from the two paths, so a route always shakes the same way.
  let hash = 2166136261;
  for (const char of `${fromPath}>${toPath}`) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  }
  return planBetween(from, to, viewport, (hash >>> 0) / 2 ** 32);
}
