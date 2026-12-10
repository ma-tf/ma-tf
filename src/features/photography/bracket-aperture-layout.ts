export type Size = { width: number; height: number };
export type Rect = { left: number; top: number; width: number; height: number };
export type BracketAperturePhase = "loading" | "failed" | "revealing" | "whole";

const BRACKET_APERTURE_GAP = 10;

const NARROW_STAGE = 768;
const NARROW_INSET = 24;
const WIDE_INSET = 48;

export function fitBracketAperture(stage: Size, image: Size): Rect {
  const inset = stage.width < NARROW_STAGE ? NARROW_INSET : WIDE_INSET;
  const availableWidth = Math.max(0, stage.width - inset * 2);
  const availableHeight = Math.max(0, stage.height - inset * 2);
  const scale = Math.min(availableWidth / image.width, availableHeight / image.height, 1);
  const width = Math.round(image.width * scale);
  const height = Math.round(image.height * scale);
  return {
    left: Math.round(inset + (availableWidth - width) / 2),
    top: Math.round(inset + (availableHeight - height) / 2),
    width,
    height,
  };
}

export function bracketApertureFrame(image: Rect): Rect {
  return {
    left: image.left - BRACKET_APERTURE_GAP,
    top: image.top - BRACKET_APERTURE_GAP,
    width: image.width + BRACKET_APERTURE_GAP * 2,
    height: image.height + BRACKET_APERTURE_GAP * 2,
  };
}

export function bracketAperturePhase({
  failed,
  fitted,
  opened,
  reduced,
}: {
  failed: boolean;
  fitted: boolean;
  opened: boolean;
  reduced: boolean;
}): BracketAperturePhase {
  if (failed) return "failed";
  if (opened) return "whole";
  if (!fitted) return "loading";
  return reduced ? "whole" : "revealing";
}
