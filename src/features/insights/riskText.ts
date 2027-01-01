import { quoteAge, type InstrumentKind, type Quote, type Timestamp } from '../../domain';

/** Less than this apart, two prices count as the same moment. */
const TOGETHER = 15 * 60_000;

/** When the newest price was made, and the shares whose price is too old to belong with it. A close stays current until the next session. */
export function pricesUsed(prices: readonly { symbol: string; kind: InstrumentKind; quote: Quote }[], now: Timestamp): { newest: Timestamp | null; older: string[] } {
  if (prices.length === 0) return { newest: null, older: [] };
  const newest = Math.max(...prices.map(({ quote }) => quote.time));
  return { newest, older: prices.filter(({ kind, quote }) => newest - quote.time > TOGETHER && quoteAge(kind, quote, now).isStale).map(({ symbol }) => symbol) };
}

/** Such as `DEMO1, DEMO2 and DEMO3`. */
export const named = (names: readonly string[]) => new Intl.ListFormat('en-AU').format(names);

/** Rounded down, because the last part of a year isn't fully paid for. Null means it was still going after 50 years. */
export function lengthOf(months: number | null): string {
  if (months === null) return 'Over 50 years';
  if (months < 24) return `${months} ${months === 1 ? 'month' : 'months'}`;
  return `About ${Math.floor(months / 12)} years`;
}
