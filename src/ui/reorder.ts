/** The sums behind dragging a row up or down a list whose rows may differ in height. */
export interface Reorder {
  /** Every row's height, in the order the list had when the drag began. */
  heights: readonly number[];
  /** Where the dragged row began. */
  from: number;
}

/** Keeps a drag inside the list. */
export function limitOffset({ heights, from }: Reorder, offset: number): number {
  return Math.min(Math.max(offset, -total(heights.slice(0, from))), total(heights.slice(from + 1)));
}

/** Where the dragged row would land. It takes a row's place once it covers half of that row. */
export function landingIndex({ heights, from }: Reorder, offset: number): number {
  const step = offset < 0 ? -1 : 1;
  let to = from;
  let passed = 0;
  for (let next = from + step; next >= 0 && next < heights.length; next += step) {
    const height = heights[next] ?? 0;
    if (Math.abs(offset) < passed + height / 2) break;
    passed += height;
    to = next;
  }
  return to;
}

/** How far a row sits from its old place once the dragged row lands at `to`. */
export function shiftOf({ heights, from }: Reorder, to: number, index: number): number {
  if (index === from) return total(heights.slice(from + 1, to + 1)) - total(heights.slice(to, from));
  const height = heights[from] ?? 0;
  if (index > from && index <= to) return -height;
  if (index < from && index >= to) return height;
  return 0;
}

function total(heights: readonly number[]): number {
  return heights.reduce((sum, height) => sum + height, 0);
}
