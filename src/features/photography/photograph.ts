export type Photograph = {
  title: string;
  camera: string;
  film?: string | undefined;
  src: string;
  thumbSrc: string;
  column: number;
  order: number;
};

export function orderPhotographs(photographs: readonly Photograph[]): Photograph[] {
  return photographs.toSorted((a, b) => a.column - b.column || a.order - b.order);
}

export type StepDelta = -1 | 1;

export function stepPosition(position: number, delta: StepDelta, count: number): number {
  return (position + delta + count) % count;
}
