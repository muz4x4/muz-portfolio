import type { IChartApi, ISeriesApi, Logical } from 'lightweight-charts';
import { fitLabels, heightOf, highAndLow, lengthOf, placeLabel, widthOf, type Box } from './chartLayout';
import { chartTime } from './priceChartTime';
import type { ChartPoint, PriceChartProps } from './priceChartTypes';

/** The room its arrow takes in a high or low label. */
const MARK_ARROW = 16;
const DAY = 86_400_000;

export interface Position {
  x: number;
  y: number;
  price: number;
  /** The label goes on whichever side has room, so it fits at any width. */
  isOnLeft: boolean;
}

export interface Layout {
  high: Position | null;
  low: Position | null;
  shade: { left: number; width: number } | null;
  /** `beyond` says which way the dashed line lies when it is too far off to draw. */
  reference: { text: string; left: number; top: number; beyond: 'up' | 'down' | null } | null;
  flows: { id: string; x: number; isIn: boolean; /** Blank where there is no room. */ text: string; under?: string | undefined; detail?: string | undefined; isOnLeft: boolean }[];
}

export const EMPTY_LAYOUT: Layout = { high: null, low: null, shade: null, reference: null, flows: [] };

/** Where a high or low is drawn, so other labels can keep clear of it. */
function boxOf({ x, y, isOnLeft }: Position, arrow: 'up' | 'down', text: string): Box {
  const width = lengthOf(text) + MARK_ARROW;
  return { left: isOnLeft ? x + 10 - width : x - 10, top: arrow === 'down' ? y - 25 : y + 6, width, height: 20 };
}

/** Where everything drawn over the chart goes, at its present size and zoom. */
export function measure(api: IChartApi, series: ISeriesApi<'Area'>[], { lines, reference, referenceName, hasExtremes, flowsFor, shade, step, formatPrice }: PriceChartProps): Layout {
  const scale = api.timeScale();
  const main = series[0];
  const width = scale.width();
  const shown = scale.getVisibleRange();
  if (!main || !shown || width === 0) return EMPTY_LAYOUT;

  const place = (point: ChartPoint): Position | null => {
    const x = scale.timeToCoordinate(chartTime(point.time, step));
    const y = main.priceToCoordinate(point.price);
    return x === null || y === null ? null : { x, y, price: point.price, isOnLeft: x > width / 2 };
  };
  const from = Number(shown.from);
  const to = Number(shown.to);
  const extremes = hasExtremes
    ? highAndLow(lines.flatMap((line) => line.points).filter(({ time }) => chartTime(time, step) >= from && chartTime(time, step) <= to))
    : null;

  /** Nothing may have traded at that very moment, so it takes the nearest point after. */
  const nearest = (time: number): number | null => {
    const index = scale.timeToIndex(chartTime(time, step), true);
    return index === null ? null : scale.logicalToCoordinate(index as unknown as Logical);
  };
  const pixelsPerDay = (width * DAY) / Math.max((to - from) * 1000, DAY);
  const flows = (flowsFor?.(pixelsPerDay) ?? []).flatMap(({ time, isIn, text, under, detail }, index) => {
    const x = nearest(time);
    return x === null || x < 0 || x > width || chartTime(time, step) < from ? [] : [{ id: `${index} ${time} ${isIn}`, x, isIn, text, under, detail }];
  });

  const left = shade && nearest(shade.start);
  const right = shade && nearest(shade.end);
  const high = extremes && place(extremes.high);
  const low = extremes && place(extremes.low);
  const shownFlows = [...fitLabels(flows.filter((flow) => flow.isIn), width), ...fitLabels(flows.filter((flow) => !flow.isIn), width)];

  function nameReference(): Layout['reference'] {
    if (reference === null || !referenceName || !main) return null;
    const visible = lines.flatMap((line) => line.points);
    if (visible.length === 0) return null;
    const text = `${referenceName} ${formatPrice(reference)}`;
    const height = api.paneSize().height;
    // Only the first line has it, and only when it is near enough to be drawn. Zooming can also leave it out of view.
    const level = main.priceLines().length > 0 ? main.priceToCoordinate(reference) : null;
    const isAbove = level === null ? reference > Math.max(...visible.map(({ price }) => price)) : level < 0;
    const beyond = level !== null && level >= 0 && level <= height ? null : isAbove ? 'up' : 'down';
    const labels = [
      ...(high ? [boxOf(high, 'down', `High ${formatPrice(high.price)}`)] : []),
      ...(low ? [boxOf(low, 'up', `Low ${formatPrice(low.price)}`)] : []),
      ...shownFlows.filter((flow) => flow.text).map((flow): Box => ({
        left: flow.isOnLeft ? flow.x - widthOf(flow) : flow.x, top: flow.isIn ? 0 : height - heightOf(flow), width: widthOf(flow), height: heightOf(flow),
      })),
    ];
    const prices = visible.flatMap((point) => place(point) ?? []);
    const box = placeLabel(lengthOf(text) + (beyond ? MARK_ARROW : 0), beyond === 'up' ? 'above' : beyond === 'down' || level === null ? 'below' : level, { width, height }, labels, prices);
    return box && { text, left: box.left, top: box.top, beyond };
  }

  return {
    high,
    low,
    reference: nameReference(),
    shade: typeof left === 'number' && typeof right === 'number' && right > left ? { left: Math.max(left, 0), width: Math.min(right, width) - Math.max(left, 0) } : null,
    flows: shownFlows,
  };
}
