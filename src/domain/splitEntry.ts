import { isIsoDate } from './dates';
import { parseAmount } from './tradeEntry';
import type { IsoDate, StockSplit } from './types';

/** The split form as typed, before it is checked. */
export interface SplitEntry {
  newUnits: string;
  oldUnits: string;
  date: string;
}

export type SplitValues = Pick<StockSplit, 'newUnits' | 'oldUnits' | 'date'>;
export type SplitProblems = Partial<Record<keyof SplitEntry, string>>;

/** `today` is the date in New York, because a split starts with that day's trading. */
export function readSplitEntry(entry: SplitEntry, today: IsoDate): { ok: true; values: SplitValues } | { ok: false; problems: SplitProblems } {
  const problems: SplitProblems = {};
  const [newUnits, oldUnits] = [parseAmount(entry.newUnits), parseAmount(entry.oldUnits)];
  if (!newUnits) problems.newUnits = 'Enter a number, more than zero.';
  if (!oldUnits) problems.oldUnits = 'Enter a number, more than zero.';
  else if (newUnits === oldUnits) problems.newUnits = 'These are the same, so nothing would change.';
  if (!isIsoDate(entry.date)) problems.date = 'Pick a date.';
  else if (entry.date > today) problems.date = 'That day hasn’t started in New York yet. Add it once it has.';
  if (!newUnits || !oldUnits || Object.keys(problems).length > 0) return { ok: false, problems };
  return { ok: true, values: { newUnits, oldUnits, date: entry.date } };
}
