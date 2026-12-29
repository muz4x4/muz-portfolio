import { CURRENCIES, type DailyClose } from '../domain';
import type { SavedSeries } from './database';
import { amount, isoDate, list, oneOf, record, UnreadableDataError } from './portfolioFormat';

/** Daily prices and exchange rates, by the id they are kept under. */
export type SavedHistory = Record<string, SavedSeries>;

/** Reads price history from a backup or another device. A damaged series is left out, because it can be downloaded again. */
export function readHistory(value: unknown): SavedHistory {
  return Object.fromEntries(Object.entries(record(value, 'price history')).flatMap(([id, item]) => {
    try {
      return [[id, readSeries(item)]];
    } catch (error) {
      if (error instanceof UnreadableDataError) return [];
      throw error;
    }
  }));
}

function readSeries(value: unknown): SavedSeries {
  const saved = record(value, 'saved prices');
  const series = record(saved['series'], 'prices');
  const closes = list(series['closes'], 'closes').map(readClose);
  if (closes.some(({ date }, place) => place > 0 && date <= (closes[place - 1]?.date ?? ''))) throw new UnreadableDataError('The prices are out of order.');
  return { series: { currency: oneOf(series['currency'], CURRENCIES, 'currency'), closes }, checkedOn: isoDate(saved['checkedOn']) };
}

function readClose(value: unknown): DailyClose {
  const day = record(value, 'close');
  const { volume } = day;
  const prices = (['open', 'high', 'low'] as const).flatMap((name) => (day[name] === undefined ? [] : [[name, amount(day[name], name)] as const]));
  return {
    date: isoDate(day['date']),
    close: amount(day['close'], 'close'),
    ...(volume === undefined ? {} : { volume: volume === null ? null : amount(volume, 'volume') }),
    ...Object.fromEntries(prices),
  };
}
