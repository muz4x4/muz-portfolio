import { latestCash } from './portfolio';
import type { IsoDate, Portfolio } from './types';

export interface CashRecord {
  /** What cash should be now, in the home currency, if every movement and trade is recorded. */
  balance: number;
  /** The first day the records would leave less than nothing, which means something earlier is missing. */
  shortOn: IsoDate | null;
}

type Records = Pick<Portfolio, 'movements' | 'trades'>;

/** Forgives rounding to the cent across years of trades. */
const TOLERANCE = 1;

/**
 * Works out cash from the records alone: every movement, plus sales, less buys.
 * An opening position cost nothing here, because it was paid for before the records began.
 */
export function cashRecord(records: Records): CashRecord {
  const days = cashByDay(records);
  return {
    balance: days.at(-1)?.value ?? 0,
    shortOn: days.find(({ value }) => value < -TOLERANCE)?.date ?? null,
  };
}

/** The balance after each day that changed it, oldest first. */
export function cashByDay({ movements, trades }: Records): { date: IsoDate; value: number }[] {
  const byDate = new Map<IsoDate, number>();
  const add = (date: IsoDate, amount: number) => byDate.set(date, (byDate.get(date) ?? 0) + amount);
  for (const { date, amount } of movements) add(date, amount);
  for (const { date, side, totalHome } of trades) {
    if (side !== 'opening') add(date, side === 'sell' ? totalHome : -totalHome);
  }
  let value = 0;
  return [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([date, amount]) => ({ date, value: (value += amount) }));
}

/** Cash can be worked out only once the money that came in is recorded. */
export function hasCashRecords({ movements }: Pick<Portfolio, 'movements'>): boolean {
  return movements.some(({ kind }) => kind === 'money-in');
}

/** How much a cash figure from the broker's file can still be trusted. */
export type Freshness = 'fresh' | 'ageing' | 'old';

export interface CashCheck {
  /** To the cent. */
  workedOut: number;
  /** The balance the user entered, less what was worked out. Null when none was entered. */
  outBy: number | null;
  /** Up to when the broker's file covers cash. Null when the records were only typed. */
  fileOn: IsoDate | null;
  freshness: Freshness | null;
}

const DAY = 86_400_000;

/** Sets the cash balance against the records. Null when the records can't say. */
export function checkCash(portfolio: Portfolio, today: IsoDate): CashCheck | null {
  if (!hasCashRecords(portfolio)) return null;
  const workedOut = toCents(cashRecord(portfolio).balance);
  const entered = latestCash(portfolio)?.balance ?? null;
  const fileOn = portfolio.cashFileOn;
  const age = fileOn === null ? null : (Date.parse(today) - Date.parse(fileOn)) / DAY;
  return {
    workedOut,
    outBy: entered === null ? null : toCents(entered - workedOut),
    fileOn,
    freshness: age === null ? null : age < 7 ? 'fresh' : age <= 30 ? 'ageing' : 'old',
  };
}

function toCents(amount: number): number {
  return Math.round(amount * 100) / 100 + 0;
}
