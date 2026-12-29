import { closeOn } from './dailySeries';
import { buildPosition, inTradeOrder } from './position';
import type { DailySeries, IsoDate, Trade } from './types';

/** A split that the prices point to and the user hasn't entered. Only ever a question. */
export interface SplitSuggestion {
  newUnits: number;
  oldUnits: number;
  /** It happened after this day, the last trade in the old units. */
  after: IsoDate;
}

/** The usual sizes. A forward split of 100 is left out, because a price typed in cents looks just the same. */
const SIZES = [2, 3, 4, 5, 6, 8, 10, 15, 20, 25, 30, 40, 50];
const KINDS = [...SIZES.map((size) => ({ newUnits: size, oldUnits: 1 })), ...[...SIZES, 100].map((size) => ({ newUnits: 1, oldUnits: size }))];
/** A day's trades can be this far from its close. */
const NOT_A_SPLIT = Math.log(1.5);
const CLOSE_ENOUGH = Math.log(1.15);

/**
 * Providers restate old closes after a split, but a trade keeps the price really paid. So a buy at ten times
 * that day's close means a 10-for-1 split since. The trades are one stock's, in today's units.
 */
export function suggestSplit(trades: readonly Trade[], history: DailySeries): SplitSuggestion | null {
  const lastClose = history.closes.at(-1)?.date ?? '';
  const { unitsLeft } = buildPosition(trades);
  const priced = inTradeOrder(trades).flatMap(({ id, side, priceEach, date }) => {
    // An opening's price is an average of earlier days.
    const close = side === 'opening' || date > lastClose ? null : closeOn(history, date);
    return close && priceEach ? [{ date, off: Math.log(priceEach / close), isHeld: (unitsLeft.get(id) ?? 0) > 0 }] : [];
  });
  const isOff = ({ off }: { off: number }) => Math.abs(off) > NOT_A_SPLIT;
  const last = priced.findLast(isOff);
  if (!last) return null;
  const old = priced.slice(0, priced.indexOf(last) + 1);
  // One odd price among good ones is a mistake, and old trades with nothing left change nothing.
  if (!old.every(isOff) || !old.some(({ isHeld }) => isHeld)) return null;
  const distance = ({ newUnits, oldUnits }: { newUnits: number; oldUnits: number }) => Math.abs(last.off - Math.log(newUnits / oldUnits));
  const nearest = KINDS.reduce((best, kind) => (distance(kind) < distance(best) ? kind : best));
  return distance(nearest) <= CLOSE_ENOUGH ? { ...nearest, after: last.date } : null;
}
