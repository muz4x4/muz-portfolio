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

/**
 * Stretches a scale to take in other values, such as an average cost, but only those within one
 * more height of it. Anything further would squash the line that matters flat.
 */
export function widenToNear(scale: { minValue: number; maxValue: number }, others: readonly number[]): { minValue: number; maxValue: number } {
  const height = scale.maxValue - scale.minValue;
  const near = others.filter((value) => value >= scale.minValue - height && value <= scale.maxValue + height);
  return { minValue: Math.min(scale.minValue, ...near), maxValue: Math.max(scale.maxValue, ...near) };
}

/** Whether a level line can join the chart and still leave the prices most of its height. */
export function isNear(value: number, lowest: number, highest: number): boolean {
  const room = (highest - lowest) / 2;
  return value >= lowest - room && value <= highest + room;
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
