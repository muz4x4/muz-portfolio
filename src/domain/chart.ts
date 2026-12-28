import { closeOn } from './dailySeries';
import { exchangeDate, extendedDay, sessionAt } from './marketHours';
import { rangeStart, type Range } from './range';
import type { DailySeries, Instrument, IsoDate, PricePoint, Quote, Timestamp } from './types';

export interface ChartInputs {
  instrument: Instrument;
  quote: Quote | undefined;
  /** Home currency per unit of the instrument's currency, now and on a past date. */
  rate: number | null;
  rateOn: (date: IsoDate) => number | null;
  daily: DailySeries | null;
  /** Bars a few minutes apart for the last few days, in the instrument's currency. */
  intraday: readonly PricePoint[];
  /** Prices this app saw live, in the instrument's currency. Fills the hours free history leaves out. */
  samples: readonly PricePoint[];
  /** Average cost of one unit in the home currency, if held. */
  averageCost: number | null;
  firstTradeDate: IsoDate | null;
  now: Timestamp;
  today: IsoDate;
}

/** Everything a price chart draws, in the home currency. */
export interface PriceChart {
  points: PricePoint[];
  /** Trades outside the main session. Drawn in another colour, on the one-day chart only. */
  extendedPoints: PricePoint[];
  reference: { kind: 'previous-close' | 'day-ago' | 'average-cost'; value: number } | null;
  /** Price change over the range, and what it is a percentage of. Null when the start is unknown. */
  change: number | null;
  changeBase: number | null;
  /** The frame of a one-day stock chart. Null for every other chart. */
  day: ReturnType<typeof extendedDay> | null;
  /** Units traded, for the same moments as the points. Empty where nobody reports them. */
  volumes: { time: Timestamp; volume: number }[];
}

const DAY = 86_400_000;
const EMPTY: PriceChart = { points: [], extendedPoints: [], reference: null, change: null, changeBase: null, day: null, volumes: [] };

export function buildChart(inputs: ChartInputs, range: Range): PriceChart {
  if (range === '1D') return inputs.instrument.kind === 'stock' ? stockDay(inputs) : lastDay(inputs);
  if (range === '5D') return { ...withChange(inputs, fiveDays(inputs)), volumes: volumesOf(inputs.intraday, inputs.now - 7 * DAY) };
  return { ...withChange(inputs, longRange(inputs, range)), volumes: dailyVolumes(inputs, range) };
}

function stockDay(inputs: ChartInputs): PriceChart {
  const { quote, rate } = inputs;
  if (rate === null) return EMPTY;
  const seen = mergePoints(inputs.intraday, inputs.samples, livePoints(quote));
  const latest = seen.at(-1);
  if (!latest) return EMPTY;

  const date = exchangeDate(latest.time);
  const day = extendedDay(date);
  const inFrame = seen.filter((point) => point.time >= day.opens && point.time <= day.closes);
  const isRegular = (point: PricePoint) =>
    sessionAt(point.time) === 'regular' || (point.time === quote?.time && point.price === quote.price);
  const points = inFrame.filter(isRegular);
  const preMarket = inFrame.filter((point) => !isRegular(point) && point.time < day.regularOpens);
  const afterHours = inFrame.filter((point) => !isRegular(point) && point.time >= day.regularCloses);
  // Join the after-hours line to the end of the main one.
  const lastRegular = points.at(-1);
  if (lastRegular && afterHours.length > 0) afterHours.unshift(lastRegular);

  // Before the market opens, the last regular price is itself the previous close.
  const isToday = quote !== undefined && exchangeDate(quote.time) === date;
  const previousClose = isToday ? quote.previousClose : (quote?.price ?? null);
  const current = isToday ? quote.price : (quote?.extended?.price ?? null);
  return {
    points: scale(points, rate),
    extendedPoints: scale([...preMarket, ...afterHours], rate),
    reference: previousClose === null ? null : { kind: 'previous-close', value: previousClose * rate },
    change: previousClose === null || current === null ? null : (current - previousClose) * rate,
    changeBase: previousClose === null ? null : previousClose * rate,
    day,
    volumes: volumesOf(inputs.intraday, day.opens, day.closes),
  };
}

function lastDay(inputs: ChartInputs): PriceChart {
  const { quote, rate, now } = inputs;
  if (rate === null) return EMPTY;
  const points = mergePoints(inputs.intraday, inputs.samples, livePoints(quote)).filter((point) => point.time >= now - DAY);
  const before = quote?.previousClose ?? null;
  return {
    ...EMPTY,
    points: scale(points, rate),
    reference: before === null ? null : { kind: 'day-ago', value: before * rate },
    change: before === null || !quote ? null : (quote.price - before) * rate,
    changeBase: before === null ? null : before * rate,
    volumes: volumesOf(inputs.intraday, now - DAY),
  };
}

function fiveDays(inputs: ChartInputs): PricePoint[] {
  const { rate, now } = inputs;
  if (rate === null) return [];
  const regular = inputs.intraday.filter(
    (point) => point.time >= now - 7 * DAY && (inputs.instrument.kind !== 'stock' || sessionAt(point.time) === 'regular'),
  );
  if (regular.length === 0) return [];
  return regular.map((point) => ({ time: point.time, price: point.price * (inputs.rateOn(exchangeDate(point.time)) ?? rate) }));
}

function longRange(inputs: ChartInputs, range: Range): PricePoint[] {
  const { daily, rateOn } = inputs;
  if (!daily) return [];
  const start = longRangeStart(inputs, range);
  let closes = daily.closes.filter((entry) => entry.date > start);
  const startClose = closeOn(daily, start);
  if (startClose !== null) closes = [{ date: start, close: startClose }, ...closes];
  return closes.flatMap(({ date, close }) => {
    const rate = rateOn(date);
    return rate === null ? [] : [{ time: Date.parse(`${date}T00:00:00Z`), price: close * rate }];
  });
}

function longRangeStart({ daily, firstTradeDate, today }: ChartInputs, range: Range): IsoDate {
  return rangeStart(range, today) ?? firstTradeDate ?? daily?.closes[0]?.date ?? '';
}

function dailyVolumes(inputs: ChartInputs, range: Range): PriceChart['volumes'] {
  const start = longRangeStart(inputs, range);
  return (inputs.daily?.closes ?? []).flatMap(({ date, volume }) => (volume && date >= start ? [{ time: Date.parse(`${date}T00:00:00Z`), volume }] : []));
}

function volumesOf(points: readonly PricePoint[], from: Timestamp, to = Infinity): PriceChart['volumes'] {
  return points.flatMap(({ time, volume }) => (volume && time >= from && time <= to ? [{ time, volume }] : []));
}

/** Ends the line at the live price and measures the change from its first point. */
function withChange(inputs: ChartInputs, history: PricePoint[]): PriceChart {
  const { quote, rate, averageCost } = inputs;
  const reference = averageCost === null ? null : { kind: 'average-cost' as const, value: averageCost };
  const first = history[0];
  if (!first || !quote || rate === null) return { ...EMPTY, points: history, reference };
  const current = quote.price * rate;
  const points = [...history.filter((point) => point.time < quote.time), { time: quote.time, price: current }];
  return { ...EMPTY, points, reference, change: current - first.price, changeBase: first.price };
}

function livePoints(quote: Quote | undefined): PricePoint[] {
  if (!quote) return [];
  const regular = { time: quote.time, price: quote.price };
  return quote.extended ? [regular, { time: quote.extended.time, price: quote.extended.price }] : [regular];
}

/** Joins sources in time order. Where two share a moment, the later argument wins. */
function mergePoints(...sources: (readonly PricePoint[])[]): PricePoint[] {
  const byTime = new Map(sources.flat().map((point) => [point.time, point.price]));
  return [...byTime].sort(([a], [b]) => a - b).map(([time, price]) => ({ time, price }));
}

function scale(points: PricePoint[], rate: number): PricePoint[] {
  return points.map((point) => ({ time: point.time, price: point.price * rate }));
}
