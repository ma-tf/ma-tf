import type { SyntheticEvent } from "react";

import {
  bracketApertureFrame,
  type BracketAperturePhase,
  bracketAperturePhase,
  fitBracketAperture,
  placeBracketApertureNeighbour,
  type Rect,
  type Size,
} from "@features/photography/bracket-aperture-layout";
import {
  type Neighbours,
  neighbourTowards,
  type StepDelta,
} from "@features/photography/photograph";
import { stepTowards, type SwipeDrag } from "@features/photography/use-swipe-step";
import { useState } from "react";

type Measured = { src: string; size: Size };
type Leaving = Measured & { carry: number; peek: Measured | null };
export type Placement = { src: string; rect: Rect };
type HeldPeek = { src: string; side: StepDelta };
type ImageLoad = SyntheticEvent<HTMLImageElement>;

export function naturalSize(image: Pick<HTMLImageElement, "naturalWidth" | "naturalHeight">): Size {
  return { width: image.naturalWidth, height: image.naturalHeight };
}

export function leavingFrom({
  measured,
  renderedSrc,
  failed,
  opened,
  carry,
  src,
  peekSize,
}: {
  measured: Measured | null;
  renderedSrc: string;
  failed: boolean;
  opened: boolean;
  carry: number;
  src: string;
  peekSize: Size | undefined;
}): Leaving | null {
  if (failed || measured?.src !== renderedSrc) return null;
  if (!opened) return { ...measured, carry: 0, peek: null };
  if (carry === 0 || !peekSize) return { ...measured, carry, peek: null };
  return { ...measured, carry, peek: { src, size: peekSize } };
}

export function peekSide(
  live: StepDelta | null,
  held: HeldPeek | null,
  src: string,
  springing: boolean,
): StepDelta | null {
  if (live) return live;
  if (!springing || held?.src !== src) return null;
  return held.side;
}

function useStepHold(src: string, carry: number, peekSize: Size | undefined) {
  const [measured, setMeasured] = useState<Measured | null>(null);
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const [renderedSrc, setRenderedSrc] = useState(src);
  const [failed, setFailed] = useState(false);
  const [opened, setOpened] = useState(false);

  if (renderedSrc !== src) {
    setRenderedSrc(src);
    setFailed(false);
    setOpened(true);
    setLeaving(leavingFrom({ measured, renderedSrc, failed, opened, carry, src, peekSize }));
  }

  return {
    incoming: measured?.src === src ? measured : null,
    leaving,
    failed,
    opened,
    release: () => setLeaving(null),
    open: () => setOpened(true),
    fail: () => setFailed(true),
    measure: (event: ImageLoad) => setMeasured({ src, size: naturalSize(event.currentTarget) }),
  };
}

function useNeighbourSizes() {
  const [sizes, setSizes] = useState<ReadonlyMap<string, Size>>(new Map());
  return {
    sizes,
    measure: (src: string, event: ImageLoad) => {
      const size = naturalSize(event.currentTarget);
      setSizes((current) => new Map(current).set(src, size));
    },
  };
}

function usePeekSide(src: string, live: StepDelta | null, springing: boolean) {
  const [held, setHeld] = useState<HeldPeek | null>(null);
  if (live && (held?.src !== src || held.side !== live)) setHeld({ src, side: live });
  return { side: peekSide(live, held, src, springing), settle: () => setHeld(null) };
}

function useFollowLatch(dragging: boolean, ready: boolean) {
  const [latched, setLatched] = useState<boolean | null>(null);
  if (dragging && latched === null) setLatched(ready);
  if (!dragging && latched !== null) setLatched(null);
  return dragging && ready && latched !== false;
}

export function placeLeaving(leaving: Leaving | null, stage: Size | null) {
  const rect = fitMeasured(stage, leaving);
  if (!leaving || !rect) return null;
  const peekRect = placeBracketApertureNeighbour(
    stage,
    rect,
    leaving.peek?.size,
    stepTowards(leaving.carry),
  );
  return {
    carry: leaving.carry,
    photograph: { src: leaving.src, rect },
    peek: leaving.peek && peekRect ? { src: leaving.peek.src, rect: peekRect } : null,
  };
}

function fitMeasured(stage: Size | null, photograph: Measured | null) {
  return stage && photograph ? fitBracketAperture(stage, photograph.size) : null;
}

type StateProps = {
  src: string;
  drag: SwipeDrag;
  neighbours: Neighbours | undefined;
  stage: Size | null;
  reduced: boolean;
};

function useFittedStep({ src, drag, neighbours, stage, reduced }: StateProps) {
  const sizes = useNeighbourSizes();
  const stepping = drag.outcome === "step" && !reduced;
  const step = useStepHold(
    src,
    stepping ? drag.offset : 0,
    stepping && neighbours ? sizes.sizes.get(src) : undefined,
  );
  const incomingFit = fitMeasured(stage, step.incoming);
  const leavingFit = fitMeasured(stage, step.leaving);
  const imageRect = incomingFit ?? leavingFit;
  const phase: BracketAperturePhase = bracketAperturePhase({
    failed: step.failed,
    fitted: imageRect !== null,
    opened: step.opened,
    reduced,
  });
  return { sizes, step, incomingFit, leavingFit, imageRect, phase };
}

function usePeek(
  { src, neighbours, stage }: StateProps,
  live: StepDelta | null,
  springing: boolean,
  { sizes, imageRect }: ReturnType<typeof useFittedStep>,
) {
  const peek = usePeekSide(src, live, springing);
  const peekSrc = peek.side && neighbours ? neighbourTowards(neighbours, peek.side) : null;
  return {
    settle: peek.settle,
    placement: peekSrc && {
      src: peekSrc,
      rect: placeBracketApertureNeighbour(stage, imageRect, sizes.sizes.get(peekSrc), peek.side),
      measure: (event: ImageLoad) => sizes.measure(peekSrc, event),
    },
  };
}

export function useBracketApertureState(props: StateProps) {
  const { drag, reduced } = props;
  const fitted = useFittedStep(props);
  const { step, incomingFit, leavingFit } = fitted;
  const following = useFollowLatch(drag.outcome === "follow", fitted.phase === "whole" && !reduced);
  const springing = drag.outcome === "back" && !step.leaving;
  const peek = usePeek(props, following ? stepTowards(drag.offset) : null, springing, fitted);
  const carry = step.leaving?.carry ?? 0;
  const held = step.leaving && !incomingFit ? carry : 0;

  if (step.leaving && incomingFit && (reduced || following)) step.release();

  return {
    phase: fitted.phase,
    step,
    imageRect: fitted.imageRect,
    shown: incomingFit !== null,
    glideFrom:
      incomingFit && leavingFit && !reduced
        ? bracketApertureFrame({ ...leavingFit, left: leavingFit.left + carry })
        : null,
    layer: { x: following ? drag.offset : held, springing, onSettled: peek.settle },
    peek: peek.placement,
    leaving: placeLeaving(step.leaving, props.stage),
  };
}
