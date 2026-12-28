interface Point {
  time: number;
  price: number;
}

export function highAndLow(points: readonly Point[]): { high: Point; low: Point } | null {
  const first = points[0];
  if (!first || points.length < 2) return null;
  let high = first;
  let low = first;
  for (const point of points) {
    if (point.price > high.price) high = point;
    if (point.price < low.price) low = point;
  }
  return { high, low };
}

const LETTER = 7.5;
const GAP = 8;

/**
 * Drops the words from flows whose labels would run into each other, keeping the largest amounts.
 * Their lines stay. Labels sit on their line's right, or on its left near the chart's edge.
 */
export function fitLabels<T extends { x: number; text: string }>(flows: readonly T[], width: number): (T & { isOnLeft: boolean })[] {
  const isPastEdge = ({ x, text }: T) => x + lengthOf(text) > width;
  const taken: { from: number; to: number }[] = [];
  const kept = new Set<T>();
  // The longest text is the largest amount, near enough, and those matter most.
  for (const flow of [...flows].sort((a, b) => b.text.length - a.text.length)) {
    const length = lengthOf(flow.text);
    const from = isPastEdge(flow) ? flow.x - length : flow.x;
    const to = from + length;
    if (taken.some((other) => from < other.to && to > other.from)) continue;
    taken.push({ from, to });
    kept.add(flow);
  }
  return flows.map((flow) => ({ ...flow, isOnLeft: isPastEdge(flow), text: kept.has(flow) ? flow.text : '' }));
}

function lengthOf(text: string): number {
  return text.length * LETTER + GAP;
}
