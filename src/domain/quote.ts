import { exchangeDate, sessionAt } from './marketHours';
import type { InstrumentKind, PricePoint, Quote, Timestamp, TypedPrice } from './types';

/** The latest regular-session price, as a provider reports it when asked. */
export interface Snapshot {
  price: number;
  time: Timestamp;
  previousClose: number | null;
}

/** Adds one stock trade. Trades outside the regular session go in `extended`, not in `price`. */
export function applyTrade(quote: Quote | undefined, trade: PricePoint): Quote {
  const session = sessionAt(trade.time);
  if (session !== 'regular') {
    if (!quote) {
      // Better a price from outside the session than none, until the snapshot arrives.
      return { price: trade.price, time: trade.time, previousClose: null, delivery: 'live', extended: null };
    }
    if (trade.time <= Math.max(quote.time, quote.extended?.time ?? 0)) return quote;
    return { ...quote, extended: { ...trade, session } };
  }
  if (!quote) return { ...trade, previousClose: null, delivery: 'live', extended: null };
  if (trade.time < quote.time) return quote;
  const isNewDay = exchangeDate(trade.time) !== exchangeDate(quote.time);
  return {
    price: trade.price,
    time: trade.time,
    previousClose: isNewDay ? quote.price : quote.previousClose,
    delivery: 'live',
    extended: null,
  };
}

/** Combines a snapshot with what is already known, keeping whichever price is newer. */
export function applySnapshot(quote: Quote | undefined, snapshot: Snapshot): Quote {
  if (!quote || snapshot.time >= quote.time || sessionAt(quote.time) !== 'regular') {
    const extended = quote?.extended && quote.extended.time > snapshot.time ? quote.extended : null;
    return { ...snapshot, delivery: 'live', extended };
  }
  const isSameDay = exchangeDate(snapshot.time) === exchangeDate(quote.time);
  return { ...quote, previousClose: isSameDay ? snapshot.previousClose : quote.previousClose };
}

export function typedQuote(typed: TypedPrice): Quote {
  return { price: typed.price, time: typed.enteredAt, previousClose: null, delivery: 'typed', extended: null };
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const STALE_WHILE_TRADING = 15 * MINUTE;
/** Covers a normal weekend plus one public holiday. */
const STALE_WHILE_CLOSED = 4 * DAY;

export function quoteAge(kind: InstrumentKind, quote: Quote, now: Timestamp): { text: string; isStale: boolean } {
  const age = Math.max(0, now - quote.time);
  const text = describeAge(age);
  if (quote.delivery === 'typed') return { text: `typed ${text}`, isStale: true };
  if (quote.delivery === 'delayed') return { text: `${text}, delayed`, isStale: true };
  const isTrading = kind !== 'stock' || sessionAt(now) === 'regular';
  return { text, isStale: age > (isTrading ? STALE_WHILE_TRADING : STALE_WHILE_CLOSED) };
}

export function describeAge(age: number): string {
  if (age < MINUTE) return `${Math.floor(age / 1000)} s`;
  if (age < HOUR) return `${Math.floor(age / MINUTE)} min`;
  if (age < DAY) return `${Math.floor(age / HOUR)} h`;
  return `${Math.floor(age / DAY)} d`;
}
