import { closeOn } from './dailySeries';
import { isIndicator } from './instrument';
import { exchangeDate, extendedDay, sessionAt } from './marketHours';
import { rangeDay, rangeStart, type Range } from './range';
import type { DailySeries, Instrument, IsoDate, PricePoint, Quote, Timestamp } from './types';

/** What a chart can cover: a range, or the last few hours on the ticker display. */
export type ChartSpan = Range | '1H' | '4H';

export interface ChartInputs {
  instrument: Instrument;
  quote: Quote | undefined;
  daily: DailySeries | null;
  /** Bars a few minutes apart for the last few days, in the instrument's currency. */
  intraday: readonly PricePoint[];
  /** Prices this app saw live, in the instrument's currency. Fills the hours free history leaves out. */
  samples: readonly PricePoint[];
  /** The same, seconds apart, for the last few hours. */
  recent: readonly PricePoint[];
  /** Average price paid for one unit in the instrument's currency, if held and known. */
  averageCost: number | null;
  firstTradeDate: IsoDate | null;
  now: Timestamp;
  today: IsoDate;
}

/** Everything a price chart draws, in the instrument's own currency. */
export interface PriceChart {
  points: PricePoint[];
  /** Trades outside the main session. Drawn in another colour, on the one-day chart only. */
  extendedPoints: PricePoint[];
  reference: { kind: 'previous-close' | 'day-ago' | 'average-cost' | 'range-start'; value: number } | null;
  /** Price change over the range, and what it is a percentage of. Null when the start is unknown. */
  change: number | null;
  changeBase: number | null;
  /** The frame of a one-day stock chart. Null for every other chart. */
  day: ReturnType<typeof extendedDay> | null;
  /** Units traded, for the same moments as the points. Empty where nobody reports them. */
  volumes: { time: Timestamp; volume: number }[];
  /** Set when the start of the day is missing, because all there is are prices seen while the app was open. */
  isPatchy: boolean;
}

const HOUR = 3_600_000;
/** A day's first price can come this long after the start without anything being missing. */
const SLOW_START = HOUR / 2;
const DAY = 24 * HOUR;
const QUARTER_HOUR = HOUR / 4;
const EMPTY: PriceChart = { points: [], extendedPoints: [], reference: null, change: null, changeBase: null, day: null, volumes: [], isPatchy: false };

export function buildChart(inputs: ChartInputs, range: ChartSpan): PriceChart {
  if (range === '1H') return lastHours(inputs, 1);
  if (range === '4H') return lastHours(inputs, 4);
  // An indicator's change is known, but a line through the few levels seen would be a guess.
  if (range === '1D' && isIndicator(inputs.instrument)) return { ...stockDay(inputs), points: [], extendedPoints: [], day: null, isPatchy: false };
  if (range === '1D') return inputs.instrument.kind === 'stock' ? stockDay(inputs) : lastDay(inputs);
  // Indicators have no history within the day, so a week is drawn from closes.
  if (range === '5D' && !isIndicator(inputs.instrument)) return fiveDays(inputs);
  return { ...withChange(inputs, longRange(inputs, range)), volumes: dailyVolumes(inputs, range) };
}

function stockDay(inputs: ChartInputs): PriceChart {
  const { quote } = inputs;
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
    points,
    extendedPoints: [...preMarket, ...afterHours],
    reference: previousClose === null ? null : { kind: 'previous-close', value: previousClose },
    change: previousClose === null || current === null ? null : current - previousClose,
    changeBase: previousClose,
    day,
    volumes: volumesOf(inputs.intraday, day.opens, day.closes),
    isPatchy: isPatchy(inputs.intraday, inFrame.filter(({ time }) => time >= day.regularOpens), day.regularOpens),
  };
}

function lastDay(inputs: ChartInputs): PriceChart {
  const { quote, now } = inputs;
  const points = mergePoints(inputs.intraday, inputs.samples, livePoints(quote)).filter((point) => point.time >= now - DAY);
  const before = quote?.previousClose ?? null;
  return {
    ...EMPTY,
    points,
    reference: before === null ? null : { kind: 'day-ago', value: before },
    change: before === null || !quote ? null : quote.price - before,
    changeBase: before,
    volumes: volumesOf(inputs.intraday, now - DAY),
    isPatchy: isPatchy(inputs.intraday, points, now - DAY),
  };
}

/** `shown` holds every price from the start on. A download that has any of it has all there is. */
function isPatchy(downloaded: readonly PricePoint[], shown: readonly PricePoint[], start: Timestamp): boolean {
  const [first] = shown;
  return first !== undefined && first.time > start + SLOW_START && !downloaded.some(({ time }) => time >= start);
}

/** Every trade counts here, in the main session or not. Changes are measured from the first price in view. */
function lastHours({ intraday, recent, quote, now }: ChartInputs, hours: number): PriceChart {
  const start = now - hours * HOUR;
  const points = mergePoints(intraday, recent, livePoints(quote)).filter((point) => point.time >= start);
  const [first, last] = [points[0], points.at(-1)];
  if (!first || !last || points.length < 2) return { ...EMPTY, points };
  return { ...EMPTY, points, reference: { kind: 'range-start', value: first.price }, change: last.price - first.price, changeBase: first.price, volumes: volumesOf(intraday, start) };
}

/** The last five sessions, measured from the close before them, as Home does. */
function fiveDays(inputs: ChartInputs): PriceChart {
  const { intraday, instrument, daily, now } = inputs;
  const before = rangeStart('5D', rangeDay('5D', now)) ?? '';
  const isStock = instrument.kind === 'stock';
  // A coin's day ends at midnight UTC.
  const bars = intraday.filter(({ time }) => (isStock ? exchangeDate(time) > before && sessionAt(time) === 'regular' : new Date(time).toISOString().slice(0, 10) > before));
  const chart = withChange(inputs, bars.map(({ time, price }) => ({ time, price })), daily && closeOn(daily, before));
  return { ...chart, volumes: volumesByQuarterHour(volumesOf(bars)) };
}

function longRange(inputs: ChartInputs, range: Range): PricePoint[] {
  const { daily } = inputs;
  if (!daily) return [];
  const start = longRangeStart(inputs, range);
  let closes = daily.closes.filter((entry) => entry.date > start);
  const startClose = closeOn(daily, start);
  if (startClose !== null) closes = [{ date: start, close: startClose }, ...closes];
  return closes.map(({ date, close }) => ({ time: Date.parse(`${date}T00:00:00Z`), price: close }));
}

function longRangeStart({ daily, firstTradeDate, today, now }: ChartInputs, range: Range): IsoDate {
  return rangeStart(range, range === '5D' ? rangeDay(range, now) : today) ?? firstTradeDate ?? daily?.closes[0]?.date ?? '';
}

function dailyVolumes(inputs: ChartInputs, range: Range): PriceChart['volumes'] {
  const start = longRangeStart(inputs, range);
  return (inputs.daily?.closes ?? []).flatMap(({ date, volume }) => (volume && date >= start ? [{ time: Date.parse(`${date}T00:00:00Z`), volume }] : []));
}

function volumesOf(points: readonly PricePoint[], from: Timestamp = -Infinity, to = Infinity): PriceChart['volumes'] {
  return points.flatMap(({ time, volume }) => (volume && time >= from && time <= to ? [{ time, volume }] : []));
}

/** The 5D chart draws a bar for each quarter of an hour, so the volumes inside it are added up. */
function volumesByQuarterHour(volumes: PriceChart['volumes']): PriceChart['volumes'] {
  const byTime = new Map<Timestamp, number>();
  for (const { time, volume } of volumes) {
    const start = Math.floor(time / QUARTER_HOUR) * QUARTER_HOUR;
    byTime.set(start, (byTime.get(start) ?? 0) + volume);
  }
  return [...byTime].map(([time, volume]) => ({ time, volume }));
}

/** Ends the line at the live price and measures the change from `before`, or else its first point. That is also the reference for one not held. */
function withChange(inputs: ChartInputs, history: PricePoint[], before: number | null = null): PriceChart {
  const { quote, averageCost } = inputs;
  const first = history[0];
  const start = before ?? first?.price;
  const reference = averageCost !== null ? { kind: 'average-cost' as const, value: averageCost } : start !== undefined ? { kind: 'range-start' as const, value: start } : null;
  if (!first || start === undefined || !quote) return { ...EMPTY, points: history, reference };
  const points = [...history.filter((point) => point.time < quote.time), { time: quote.time, price: quote.price }];
  return { ...EMPTY, points, reference, change: quote.price - start, changeBase: start };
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
