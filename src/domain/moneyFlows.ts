import type { IsoDate, Movement } from './types';

/** Money put in and taken out, both as positive amounts. `after` leaves out that day and any before it. */
export function moneyMoved(movements: readonly Movement[], after: IsoDate | null): { moneyIn: number; moneyOut: number } {
  let [moneyIn, moneyOut] = [0, 0];
  for (const { kind, amount, date } of movements) {
    if (after !== null && date <= after) continue;
    if (kind === 'money-in') moneyIn += amount;
    if (kind === 'money-out') moneyOut -= amount;
  }
  return { moneyIn, moneyOut };
}

/** Profit that no trade holds: dividends, and fees and interest charged on their own. A trade's own fees are already in its total. */
export interface Income {
  dividends: number;
  /** Fees, interest and corrections. Below zero when more was charged than earned. */
  other: number;
}

/** What came in up to and including a day, or ever. `after` leaves out that day and any before it. */
export function incomeBetween(movements: readonly Movement[], after: IsoDate | null, upTo: IsoDate | null = null): Income {
  const income: Income = { dividends: 0, other: 0 };
  for (const { kind, amount, date } of movements) {
    if ((after !== null && date <= after) || (upTo !== null && date > upTo)) continue;
    if (kind === 'dividend') income.dividends += amount;
    if (kind === 'other') income.other += amount;
  }
  return income;
}

export interface Flow {
  /** The latest day in the group. */
  date: IsoDate;
  /** Above zero for money in, below for money out. */
  amount: number;
  count: number;
}

export type FlowPeriod = 'day' | 'month' | 'year';

/** Money in and money out, added up by period but never set against each other. Oldest first. */
export function groupFlows(movements: readonly Movement[], period: FlowPeriod): Flow[] {
  const length = { day: 10, month: 7, year: 4 }[period];
  const groups = new Map<string, Flow>();
  for (const { kind, date, amount } of movements) {
    if (kind !== 'money-in' && kind !== 'money-out') continue;
    const id = `${date.slice(0, length)} ${kind}`;
    const group = groups.get(id);
    groups.set(id, { date: group && group.date > date ? group.date : date, amount: (group?.amount ?? 0) + amount, count: (group?.count ?? 0) + 1 });
  }
  return [...groups.values()].sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);
}
