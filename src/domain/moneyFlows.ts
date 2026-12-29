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
