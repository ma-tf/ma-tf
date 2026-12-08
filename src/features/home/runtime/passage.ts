import { placeOf, type Place } from "@lib/page-inventory";

type Passage = {
  kind: "depth" | "pan" | "sideways";
  from: Place;
  to: Place;
  waypoints: readonly Place[];
};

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

export function passage(fromPath: string, toPath: string): Passage | undefined {
  const from = placeOf(fromPath);
  const to = placeOf(toPath);
  if (!from || !to || samePlace(from, to)) return undefined;
  const fromLine = lineOf(from);
  const toLine = lineOf(to);
  const junction = fromLine.findIndex((place) => toLine.some((other) => samePlace(place, other)));
  const junctionPlace = fromLine[junction] ?? to;
  const junctionOnToLine = toLine.findIndex((place) => samePlace(place, junctionPlace));
  if (from.kind === "section" && to.kind === "section" && from.turn !== to.turn) {
    return {
      kind: "pan",
      from,
      to,
      waypoints: [...fromLine.slice(1, -1), ...toLine.slice(1, -1).reverse()],
    };
  }
  const waypoints = [
    ...fromLine.slice(1, junction + 1),
    ...toLine.slice(0, junctionOnToLine).reverse(),
  ].slice(0, -1);
  const kind = descends(from, to) || descends(to, from) ? "depth" : "sideways";
  return { kind, from, to, waypoints };
}
