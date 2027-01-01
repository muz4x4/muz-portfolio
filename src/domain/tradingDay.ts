import { addDays, localDate } from './dates';
import { exchangeDate, lastRegularMoment } from './marketHours';
import type { InstrumentKind, IsoDate, Quote, Timestamp, Trade } from './types';

const DAY = 86_400_000;

/** Starts the id of every trade that came from a slip. Unlike one typed by hand, its `enteredAt` is when it happened. */
export const FROM_SLIP = 'slip:';

/** Whether `enteredAt` is when a broker says it happened, and not when it was typed. */
export function isMomentKnown({ id, source, reference }: Pick<Trade, 'id' | 'source' | 'reference'>): boolean {
  return (source === 'file' && reference !== null) || id.startsWith(FROM_SLIP);
}

/**
 * Whether a trade came after the previous close, so that it belongs to the same day as the price. A broker's trade
 * says when it happened, or at least on which US day. A typed one has only a date on this device, and in Australia one US session falls on two
 * of those, so it belongs to the last session that had begun by then. A coin never closes, so its day is 24 hours.
 */
export function isSincePreviousClose(kind: InstrumentKind, trade: Trade, quote: Quote): boolean {
  const { date, enteredAt } = trade;
  // Most trades are old, and the clock in New York is slow to work out.
  if (date < addDays(localDate(quote.time), -2)) return false;
  // A date the user has corrected no longer goes with the moment in the file.
  const isNear = enteredAt > startOfDay(date) - DAY && enteredAt < startOfDay(date) + 2 * DAY;
  const isExact = isMomentKnown(trade) && isNear;
  const moment = isExact || localDate(enteredAt) === date ? enteredAt : startOfDay(addDays(date, 1)) - 1;
  if (kind !== 'stock') return moment > quote.time - DAY;
  // A file with no times, such as Yahoo's, gives the date in New York.
  if (trade.source === 'file' && !isMomentKnown(trade)) return date >= exchangeDate(quote.time);
  return exchangeDate(isExact ? moment : lastRegularMoment(moment)) >= exchangeDate(quote.time);
}

/** Midnight on this device. */
function startOfDay(date: IsoDate): Timestamp {
  return new Date(`${date}T00:00:00`).getTime();
}

export interface LatestDay {
  isToday: boolean;
  /** Its date on this device. */
  localDate: IsoDate;
  /** Its date in New York. Null when it is today, or when coins, which trade every day, are counted with the stocks. */
  usDate: IsoDate | null;
}

/** The day that the change on 1D belongs to. On a weekend or a holiday that is the last day stocks traded, not today. */
export function latestDay(prices: readonly { kind: InstrumentKind; time: Timestamp }[], now: Timestamp): LatestDay {
  const stocks = prices.filter(({ kind }) => kind === 'stock');
  const newest = Math.max(0, ...stocks.map(({ time }) => time));
  const today = localDate(now);
  const date = newest === 0 ? today : localDate(newest);
  if (date >= today) return { isToday: true, localDate: today, usDate: null };
  return { isToday: false, localDate: date, usDate: stocks.length < prices.length ? null : exchangeDate(newest) };
}
