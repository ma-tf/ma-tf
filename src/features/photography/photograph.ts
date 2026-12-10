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
