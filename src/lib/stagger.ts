export function stagger(start: number, step: number, max = Number.POSITIVE_INFINITY) {
  return (index: number) => `${start + step * Math.min(index, max)}ms`;
}
