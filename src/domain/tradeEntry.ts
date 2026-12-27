import { isIsoDate } from './dates';
import type { IsoDate, Trade, TradeSide } from './types';

/** A trade form as typed, before it is checked. */
export interface TradeEntry {
  side: TradeSide;
  units: string;
  priceEach: string;
  totalHome: string;
  date: string;
  reference: string;
}

export type TradeValues = Pick<Trade, 'side' | 'units' | 'priceEach' | 'totalHome' | 'date' | 'reference'>;
export type EntryProblems = Partial<Record<keyof TradeEntry, string>>;
export type EntryResult = { ok: true; values: TradeValues } | { ok: false; problems: EntryProblems };

/** Reads an amount as people type it, such as `$1,234.50`. Null if it is not a plain positive number. */
export function parseAmount(text: string): number | null {
  const tidy = text.trim().replace(/^A?\$/, '').replace(/\s/g, '');
  if (!/^(\d{1,3}(,\d{3})+|\d*)(\.\d+)?$/.test(tidy) || tidy === '') return null;
  const value = Number(tidy.replaceAll(',', ''));
  return Number.isFinite(value) ? value : null;
}

export function readTradeEntry(entry: TradeEntry, context: { today: IsoDate; needsPrice: boolean }): EntryResult {
  const problems: EntryProblems = {};
  const units = parseAmount(entry.units);
  if (!units) problems.units = 'Enter how many units, more than zero.';

  const isPriceBlank = entry.priceEach.trim() === '';
  const priceEach = isPriceBlank ? null : parseAmount(entry.priceEach);
  if (isPriceBlank ? context.needsPrice : priceEach === null) problems.priceEach = 'Enter the price of one unit.';

  const totalHome = parseAmount(entry.totalHome);
  if (totalHome === null) problems.totalHome = 'Enter the total, such as 8,000.';

  if (!isIsoDate(entry.date)) problems.date = 'Pick a date.';
  else if (entry.date > context.today) problems.date = 'The date can’t be in the future.';

  if (!units || totalHome === null || Object.keys(problems).length > 0) return { ok: false, problems };
  return {
    ok: true,
    values: { side: entry.side, units, priceEach, totalHome, date: entry.date, reference: entry.reference.trim() || null },
  };
}
