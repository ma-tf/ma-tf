import {
  bracketApertureFrame,
  bracketAperturePhase,
  fitBracketAperture,
  placeBracketApertureNeighbour,
} from "@features/photography/bracket-aperture-layout";
import { describe, expect, it } from "vite-plus/test";

describe("fitBracketAperture", () => {
  it("fits a landscape photo to the height of a wide stage and centres it across", () => {
    expect(fitBracketAperture({ width: 1440, height: 700 }, { width: 3000, height: 2000 })).toEqual(
      { left: 267, top: 48, width: 906, height: 604 },
    );
  });

  it("fits a portrait photo to the width of a narrow stage and centres it down", () => {
    expect(fitBracketAperture({ width: 390, height: 700 }, { width: 2000, height: 3000 })).toEqual({
      left: 24,
      top: 94,
      width: 342,
      height: 513,
    });
  });

  it("fits a landscape photo to the width of a narrow stage", () => {
    expect(fitBracketAperture({ width: 390, height: 700 }, { width: 3000, height: 2000 })).toEqual({
      left: 24,
      top: 236,
      width: 342,
      height: 228,
    });
  });

  it("never enlarges a photo beyond its natural size", () => {
    expect(fitBracketAperture({ width: 1440, height: 800 }, { width: 400, height: 300 })).toEqual({
      left: 520,
      top: 250,
      width: 400,
      height: 300,
    });
  });

  it("collapses to nothing on a stage too small to hold the photo", () => {
    expect(fitBracketAperture({ width: 30, height: 30 }, { width: 400, height: 300 })).toEqual({
      left: 24,
      top: 24,
      width: 0,
      height: 0,
    });
  });
});

describe("bracketApertureFrame", () => {
  it("sits the frame ten pixels outside the photo on every side", () => {
    expect(bracketApertureFrame({ left: 267, top: 48, width: 906, height: 604 })).toEqual({
      left: 257,
      top: 38,
      width: 926,
      height: 624,
    });
  });

  it("keeps the frame inside the stage for every fitted photo", () => {
    const stages = [
      { width: 1440, height: 700 },
      { width: 390, height: 600 },
    ];
    const photos = [
      { width: 3000, height: 2000 },
      { width: 2000, height: 3000 },
      { width: 4000, height: 1000 },
    ];
    for (const stage of stages) {
      for (const photo of photos) {
        const frame = bracketApertureFrame(fitBracketAperture(stage, photo));
        expect(frame.left).toBeGreaterThanOrEqual(0);
        expect(frame.top).toBeGreaterThanOrEqual(0);
        expect(frame.left + frame.width).toBeLessThanOrEqual(stage.width);
        expect(frame.top + frame.height).toBeLessThanOrEqual(stage.height);
      }
    }
  });
});

describe("bracketAperturePhase", () => {
  const settled = { failed: false, fitted: true, opened: false, reduced: false };

  it("reports a failed load ahead of every other state", () => {
    expect(bracketAperturePhase({ ...settled, failed: true, opened: true })).toBe("failed");
  });

  it("is loading until the photo is fitted to the stage", () => {
    expect(bracketAperturePhase({ ...settled, fitted: false, reduced: true })).toBe("loading");
  });

  it("reveals a fitted photo, then shows it whole once open", () => {
    expect(bracketAperturePhase(settled)).toBe("revealing");
    expect(bracketAperturePhase({ ...settled, opened: true })).toBe("whole");
  });

  it("shows a fitted photo whole at once under reduced motion", () => {
    expect(bracketAperturePhase({ ...settled, reduced: true })).toBe("whole");
  });

  it("stays whole once open while a stepped-to photo loads", () => {
    expect(bracketAperturePhase({ ...settled, fitted: false, opened: true })).toBe("whole");
  });
});

describe("placeBracketApertureNeighbour", () => {
  const stage = { width: 390, height: 700 };
  const image = { left: 24, top: 94, width: 342, height: 513 };

  it("places the next photograph 16px past the frame's right edge, fitted to its own shape", () => {
    expect(placeBracketApertureNeighbour(stage, image, { width: 3000, height: 2000 }, 1)).toEqual({
      left: 392,
      top: 236,
      width: 342,
      height: 228,
    });
  });

  it("places the previous photograph 16px before the frame's left edge", () => {
    expect(placeBracketApertureNeighbour(stage, image, { width: 2000, height: 3000 }, -1)).toEqual({
      left: -344,
      top: 94,
      width: 342,
      height: 513,
    });
  });

  it.each([
    ["the stage is unmeasured", null, image, { width: 3000, height: 2000 }, 1],
    ["the photograph is unfitted", stage, null, { width: 3000, height: 2000 }, 1],
    ["the neighbour is unmeasured", stage, image, undefined, 1],
    ["there is no direction", stage, image, { width: 3000, height: 2000 }, null],
  ] as const)("places nothing while %s", (_, onStage, fitted, size, side) => {
    expect(placeBracketApertureNeighbour(onStage, fitted, size, side)).toBeNull();
  });
});
