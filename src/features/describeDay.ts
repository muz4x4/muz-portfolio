import { isIndicator, latestDay, type Instrument, type LatestDay, type Quote } from '../domain';
import { useNow } from './hooks';

/** What a change on 1D is called: today, or the day it was. */
export function describeDay({ isToday, usDate }: LatestDay, isUs = true): string {
  if (isToday) return 'today';
  return usDate === null ? 'last trading day' : `${formatDay(usDate)}${isUs ? ' (US)' : ''}`;
}

/** The same for one stock, where a price from outside the main session can be newer. */
export function useDayName(instrument: Instrument, quote: Quote | undefined): string {
  const now = useNow(60_000);
  if (!quote) return 'today';
  // An index may be another country's.
  return describeDay(latestDay([{ kind: instrument.kind, time: quote.extended?.time ?? quote.time }], now), !isIndicator(instrument));
}

function formatDay(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '');
}
