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

export type Neighbours = { previous: string; next: string };

export function neighbourTowards(neighbours: Neighbours, delta: StepDelta): string {
  return delta > 0 ? neighbours.next : neighbours.previous;
}

export function stepPosition(position: number, delta: StepDelta, count: number): number {
  return (position + delta + count) % count;
}
