import type { IsoDate, Portfolio } from './types';

export interface CashRecord {
  /** What cash should be now, in the home currency, if every movement and trade is recorded. */
  balance: number;
  /** The first day the records would leave less than nothing, which means something earlier is missing. */
  shortOn: IsoDate | null;
}

/** Forgives rounding to the cent across years of trades. */
const TOLERANCE = 1;

/**
 * Works out cash from the records alone: every movement, plus sales, less buys.
 * An opening position cost nothing here, because it was paid for before the records began.
 */
export function cashRecord({ movements, trades }: Pick<Portfolio, 'movements' | 'trades'>): CashRecord {
  const byDate = new Map<IsoDate, number>();
  const add = (date: IsoDate, amount: number) => byDate.set(date, (byDate.get(date) ?? 0) + amount);
  for (const { date, amount } of movements) add(date, amount);
  for (const { date, side, totalHome } of trades) {
    if (side !== 'opening') add(date, side === 'sell' ? totalHome : -totalHome);
  }
  let balance = 0;
  let shortOn: IsoDate | null = null;
  for (const [date, amount] of [...byDate].sort(([a], [b]) => a.localeCompare(b))) {
    balance += amount;
    if (balance < -TOLERANCE) shortOn ??= date;
  }
  return { balance, shortOn };
}
