import { addDays } from './dates';
import { exchangeDate, exchangeTime } from './marketHours';
import type { DailyClose, IsoDate, PricePoint, Quote, StockSplit, Trade } from './types';

/**
 * Share splits, and reverse splits, where the units get fewer. A split never changes a saved trade, so a
 * broker's file loaded again still matches. Instead, everything is worked out in today's units: older units
 * are multiplied, and older prices divided. The trades' totals, and so the profit, stay as they were.
 */

/** Two this close together are one split with its date mistyped. */
export const SPLIT_GAP_DAYS = 7;

export function splitRatio({ newUnits, oldUnits }: Pick<StockSplit, 'newUnits' | 'oldUnits'>): number {
  return newUnits / oldUnits;
}

/** The same split of the same stock always has the same id, so entering it on two devices never counts it twice. */
export function splitId(instrumentId: string, date: IsoDate): string {
  return `split:${instrumentId}:${date}`;
}

export function isNearSplit(a: StockSplit, b: StockSplit): boolean {
  return a.instrumentId === b.instrumentId && addDays(a.date, SPLIT_GAP_DAYS) >= b.date && addDays(b.date, SPLIT_GAP_DAYS) >= a.date;
}

export function splitsOf(splits: readonly StockSplit[], instrumentId: string): StockSplit[] {
  return splits.filter((split) => split.instrumentId === instrumentId).sort((a, b) => a.date.localeCompare(b.date));
}

/** What so many units held on a date have become. A split counts from the start of its day. */
export function unitsNow(units: number, date: IsoDate, ownSplits: readonly StockSplit[]): number {
  return ownSplits.reduce((count, split) => (split.date > date ? (count * split.newUnits) / split.oldUnits : count), units);
}

/** Trades as if every split had already happened when they were made. Any others are returned as they are. */
export function inUnitsNow(trades: readonly Trade[], splits: readonly StockSplit[]): Trade[] {
  return trades.map((trade) => {
    const own = splits.filter(({ instrumentId, date }) => instrumentId === trade.instrumentId && date > trade.date);
    if (own.length === 0) return trade;
    const units = unitsNow(trade.units, trade.date, own);
    return { ...trade, units, priceEach: trade.priceEach === null ? null : (trade.priceEach * trade.units) / units };
  });
}

/** Whether a price is still from before a split, going by a price from after it. */
function isFromBefore(price: number, after: number, ratio: number): boolean {
  const distance = (candidate: number) => Math.abs(Math.log(candidate / after));
  return distance(price / ratio) < distance(price);
}

interface Kind<T> {
  isBefore(item: T, split: StockSplit): boolean;
  priceOf(item: T): number;
  divide(item: T, ratio: number): T;
}

/**
 * Providers restate some old prices after a split and not others, and stored ones may be older still. So this
 * looks at the prices on each side of the split, and divides the earlier ones only if they need it.
 */
function restate<T>(items: readonly T[], ownSplits: readonly StockSplit[], priceNow: number | null, { isBefore, priceOf, divide }: Kind<T>): readonly T[] {
  let restated = items;
  for (const split of [...ownSplits].reverse()) {
    const found = restated.findIndex((item) => !isBefore(item, split));
    const count = found < 0 ? restated.length : found;
    const [last, next] = [restated[count - 1], restated[count]];
    const after = next === undefined ? priceNow : priceOf(next);
    const ratio = splitRatio(split);
    if (last === undefined || after === null || !isFromBefore(priceOf(last), after, ratio)) continue;
    restated = restated.map((item, index) => (index < count ? divide(item, ratio) : item));
  }
  return restated;
}

/** `priceNow` is only needed while no close is from after the newest split. Splits and closes are oldest first. */
export function restateCloses(closes: readonly DailyClose[], ownSplits: readonly StockSplit[], priceNow: number | null): readonly DailyClose[] {
  return restate(closes, ownSplits, priceNow, {
    isBefore: ({ date }, split) => date < split.date,
    priceOf: ({ close }) => close,
    divide({ open, high, low, volume, ...day }, ratio) {
      const others = open === undefined || high === undefined || low === undefined ? {} : { open: open / ratio, high: high / ratio, low: low / ratio };
      return { ...day, close: day.close / ratio, ...(volume === undefined ? {} : { volume: volume && volume * ratio }), ...others };
    },
  });
}

export function restatePoints(points: readonly PricePoint[], ownSplits: readonly StockSplit[], priceNow: number | null): readonly PricePoint[] {
  const starts = new Map(ownSplits.map(({ id, date }) => [id, exchangeTime(date, 0, 0)]));
  return restate(points, ownSplits, priceNow, {
    isBefore: ({ time }, { id }) => time < (starts.get(id) ?? 0),
    priceOf: ({ price }) => price,
    divide: (point, ratio) => ({ ...point, price: point.price / ratio, ...(point.volume === undefined ? {} : { volume: point.volume * ratio }) }),
  });
}

/** Longer than a weekend and a public holiday, so it covers the first day of trading after a split. */
const PREVIOUS_CLOSE_DAYS = 5;

/** The last price seen may be from before the split. For a day or so after, the previous close may be too. */
export function restateQuote(quote: Quote, ownSplits: readonly StockSplit[]): Quote {
  const day = exchangeDate(quote.time);
  const later = ownSplits.filter(({ date }) => date > day).map(splitRatio);
  const recent = ownSplits.filter(({ date }) => date <= day && date > addDays(day, -PREVIOUS_CLOSE_DAYS)).map(splitRatio);
  if (later.length + recent.length === 0) return quote;

  const divideAll = (price: number) => later.reduce((left, ratio) => left / ratio, price);
  const divideIfOld = (price: number, ratios: readonly number[], after: number) =>
    ratios.reduce((left, ratio) => (isFromBefore(left, after, ratio) ? left / ratio : left), price);
  const price = divideAll(quote.price);
  return {
    ...quote,
    price,
    previousClose: quote.previousClose === null ? null : divideAll(divideIfOld(quote.previousClose, recent, quote.price)),
    // A price from before the market opens can already be from after the split.
    extended: quote.extended && { ...quote.extended, price: divideIfOld(quote.extended.price, later, price) },
  };
}
