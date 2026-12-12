import {
  leavingFrom,
  naturalSize,
  peekSide,
  placeLeaving,
} from "@features/photography/bracket-aperture-state";
import { describe, expect, it } from "vite-plus/test";

const OLD = "https://cdn.example/old.webp";
const NEW = "https://cdn.example/new.webp";
const LANDSCAPE = { width: 3000, height: 2000 };
const PORTRAIT = { width: 2000, height: 3000 };

const step = {
  measured: { src: OLD, size: LANDSCAPE },
  renderedSrc: OLD,
  failed: false,
  opened: true,
  carry: -80,
  src: NEW,
  peekSize: PORTRAIT,
};

describe("naturalSize", () => {
  it("reads an image's natural size", () => {
    expect(naturalSize({ naturalWidth: 3000, naturalHeight: 2000 })).toEqual(LANDSCAPE);
  });
});

describe("leavingFrom", () => {
  it("carries the old photograph off with the peeking neighbour", () => {
    expect(leavingFrom(step)).toEqual({
      src: OLD,
      size: LANDSCAPE,
      carry: -80,
      peek: { src: NEW, size: PORTRAIT },
    });
  });

  it("holds nothing back from a photograph that failed", () => {
    expect(leavingFrom({ ...step, failed: true })).toBeNull();
  });

  it("holds nothing back when the shown photograph was never measured", () => {
    expect(leavingFrom({ ...step, measured: null })).toBeNull();
    expect(leavingFrom({ ...step, measured: { src: NEW, size: LANDSCAPE } })).toBeNull();
  });

  it("carries nothing off a step taken before the photograph opened", () => {
    expect(leavingFrom({ ...step, opened: false })).toEqual({
      src: OLD,
      size: LANDSCAPE,
      carry: 0,
      peek: null,
    });
  });

  it("brings no neighbour along on a key step or before the neighbour was measured", () => {
    expect(leavingFrom({ ...step, carry: 0 })?.peek).toBeNull();
    expect(leavingFrom({ ...step, peekSize: undefined })).toEqual({
      src: OLD,
      size: LANDSCAPE,
      carry: -80,
      peek: null,
    });
  });
});

describe("peekSide", () => {
  it("follows the live drag over the side it held", () => {
    expect(peekSide(-1, { src: OLD, side: 1 }, OLD, false)).toBe(-1);
  });

  it("keeps the held side while springing back", () => {
    expect(peekSide(null, { src: OLD, side: 1 }, OLD, true)).toBe(1);
  });

  it("shows nothing once the drag is neither live nor springing back", () => {
    expect(peekSide(null, { src: OLD, side: 1 }, OLD, false)).toBeNull();
    expect(peekSide(null, null, OLD, true)).toBeNull();
  });

  it("shows nothing for a side held on a photograph that has since changed", () => {
    expect(peekSide(null, { src: OLD, side: 1 }, NEW, true)).toBeNull();
  });
});

describe("placeLeaving", () => {
  const stage = { width: 1440, height: 700 };
  const leaving = { src: OLD, size: LANDSCAPE, carry: -80, peek: { src: NEW, size: PORTRAIT } };

  it("places the leaving photograph at its fit and the neighbour beside its frame", () => {
    expect(placeLeaving(leaving, stage)).toEqual({
      carry: -80,
      photograph: { src: OLD, rect: { left: 267, top: 48, width: 906, height: 604 } },
      peek: { src: NEW, rect: { left: 1199, top: 48, width: 403, height: 604 } },
    });
  });

  it("places no neighbour without one", () => {
    expect(placeLeaving({ ...leaving, peek: null }, stage)?.peek).toBeNull();
  });

  it("places nothing with nothing leaving or no stage", () => {
    expect(placeLeaving(null, stage)).toBeNull();
    expect(placeLeaving(leaving, null)).toBeNull();
  });
});
