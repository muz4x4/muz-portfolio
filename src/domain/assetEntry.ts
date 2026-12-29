import { isIsoDate } from './dates';
import { parseAmount } from './tradeEntry';
import type { IsoDate, Valuation } from './types';

/** A valuation form as typed, before it is checked. */
export interface ValuationEntry {
  value: string;
  date: string;
  comment: string;
}

export type ValuationValues = Pick<Valuation, 'value' | 'date' | 'comment'>;
export type ValuationProblems = Partial<Record<keyof ValuationEntry, string>>;

export function valuationEntryOf({ value, date, comment }: Valuation): ValuationEntry {
  return { value: String(value), date, comment: comment ?? '' };
}

export function readValuationEntry(entry: ValuationEntry, today: IsoDate): { ok: true; values: ValuationValues } | { ok: false; problems: ValuationProblems } {
  const problems: ValuationProblems = {};
  const value = parseAmount(entry.value);
  if (value === null) problems.value = 'Enter what it’s worth, such as 20,000.';
  if (!isIsoDate(entry.date)) problems.date = 'Pick a date.';
  else if (entry.date > today) problems.date = 'The date can’t be in the future.';
  if (value === null || Object.keys(problems).length > 0) return { ok: false, problems };
  return { ok: true, values: { value, date: entry.date, comment: entry.comment.trim() || null } };
}

/** Beyond this many times its neighbour, either way, a value is more likely a slip of the finger. */
const UNUSUAL = 1.5;

/**
 * The valuation that a new one looks wrong beside, or null if it looks right. That is the one before it, or for
 * the earliest date the one after. `others` are the asset's other valuations, oldest first.
 */
export function unusualBeside({ value, date }: Pick<ValuationValues, 'value' | 'date'>, others: readonly Valuation[]): Valuation | null {
  const neighbour = others.findLast((other) => other.date <= date) ?? others[0];
  if (!neighbour || neighbour.value === value) return null;
  const [smaller, larger] = [Math.min(value, neighbour.value), Math.max(value, neighbour.value)];
  return larger > smaller * UNUSUAL ? neighbour : null;
}
