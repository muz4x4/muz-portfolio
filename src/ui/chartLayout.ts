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
export function fitLabels<T extends { x: number } & FlowWords>(flows: readonly T[], width: number): (T & { isOnLeft: boolean })[] {
  const isPastEdge = (flow: T) => flow.x + widthOf(flow) > width;
  const taken: { from: number; to: number }[] = [];
  const kept = new Set<T>();
  // The longest text is the largest amount, near enough, and those matter most.
  for (const flow of [...flows].sort((a, b) => b.text.length - a.text.length)) {
    const length = widthOf(flow);
    const from = isPastEdge(flow) ? flow.x - length : flow.x;
    const to = from + length;
    if (taken.some((other) => from < other.to && to > other.from)) continue;
    taken.push({ from, to });
    kept.add(flow);
  }
  return flows.map((flow) => ({ ...flow, isOnLeft: isPastEdge(flow), text: kept.has(flow) ? flow.text : '' }));
}

interface FlowWords {
  text: string;
  under?: string | undefined;
}

export function widthOf({ text, under = '' }: FlowWords): number {
  return Math.max(lengthOf(text), lengthOf(under));
}

export function heightOf({ under }: FlowWords): number {
  return under ? 36 : 20;
}

/** Roughly how wide a label is, since it is placed before it is drawn. */
export function lengthOf(text: string): number {
  return text.length * LETTER + GAP;
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const LABEL_HEIGHT = 20;
/** Clear of the line itself, and of the chart's edges. */
const LABEL_GAP = 4;

/**
 * Where to put a level line's name, so it can be read on any size of screen: just above or below the
 * line, at the left, the middle or the right. Never over another label if that can be helped, and then
 * wherever it covers least of the prices. For a line out of view, `y` is `above` or `below`, and its
 * name goes at that edge.
 */
export function placeLabel(width: number, y: number | 'above' | 'below', chart: { width: number; height: number }, labels: readonly Box[], prices: readonly { x: number; y: number }[]): Box | null {
  const right = Math.max(chart.width - width - LABEL_GAP, LABEL_GAP);
  const beside = y === 'above' ? [LABEL_GAP] : y === 'below' ? [chart.height - LABEL_HEIGHT - LABEL_GAP] : [y - LABEL_HEIGHT - LABEL_GAP, y + LABEL_GAP];
  const tops = beside.filter((top) => top >= 0 && top + LABEL_HEIGHT <= chart.height);
  const places = tops.flatMap((top) => [LABEL_GAP, right / 2, right].map((left): Box => ({ left, top, width, height: LABEL_HEIGHT })));
  const cost = (box: Box) => labels.filter((label) => isOver(box, label)).length * (prices.length + 1)
    + prices.filter(({ x, y: priceY }) => isOver(box, { left: x, top: priceY, width: 0, height: 0 })).length;
  return places.reduce<{ box: Box; cost: number } | null>((best, box) => {
    const found = cost(box);
    return best && best.cost <= found ? best : { box, cost: found };
  }, null)?.box ?? null;
}

function isOver(a: Box, b: Box): boolean {
  return a.left < b.left + b.width + 0.01 && b.left < a.left + a.width && a.top < b.top + b.height + 0.01 && b.top < a.top + a.height;
}
