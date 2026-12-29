import { latestCash, setCash } from './portfolio';
import type { CashEntry, IsoDate, Movement, Portfolio, Timestamp, Trade } from './types';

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

export interface CashDay {
  date: IsoDate;
  /** Cash at the end of the day. */
  value: number;
  change: number;
  /** What changed it. */
  movements: Movement[];
  trades: Trade[];
}

/** The balance after each day that changed it, oldest first. */
export function cashByDay({ movements, trades }: Records): CashDay[] {
  const days = new Map<IsoDate, CashDay>();
  const dayOf = (date: IsoDate): CashDay => {
    const day = days.get(date) ?? { date, value: 0, change: 0, movements: [], trades: [] };
    days.set(date, day);
    return day;
  };
  for (const movement of movements) {
    const day = dayOf(movement.date);
    day.movements.push(movement);
    day.change += movement.amount;
  }
  for (const trade of trades) {
    if (trade.side === 'opening') continue;
    const day = dayOf(trade.date);
    day.trades.push(trade);
    day.change += trade.side === 'sell' ? trade.totalHome : -trade.totalHome;
  }
  let value = 0;
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date)).map((day) => ({ ...day, value: (value += day.change) }));
}

/** Cash can be worked out only once the money that came in is recorded. */
export function hasCashRecords({ movements }: Pick<Portfolio, 'movements'>): boolean {
  return movements.some(({ kind }) => kind === 'money-in');
}

/**
 * Starts the id of a balance typed over the records. Kept in the id, so the saved data has the same
 * shape as before, and a balance typed by an older version is never taken for an override.
 */
const OVERRIDE = 'override:';

export interface CashNow {
  balance: number;
  /** `records`: worked out from the broker's files. `override`: typed over them. `typed`: there are no files. */
  source: 'records' | 'override' | 'typed';
  /** When it was typed. Null when it is worked out. */
  enteredAt: Timestamp | null;
}

/** Whether a broker's cash file is loaded, so cash needn't be typed. */
export function isCashWorkedOut(portfolio: Portfolio): boolean {
  return portfolio.cashFileOn !== null && hasCashRecords(portfolio);
}

/** The cash that every total uses. Null until there is a file or a typed balance. */
export function cashNow(portfolio: Portfolio): CashNow | null {
  if (!isCashWorkedOut(portfolio)) {
    const typed = latestCash(portfolio);
    return typed && { balance: typed.balance, source: 'typed', enteredAt: typed.enteredAt };
  }
  const override = latestCash({ cashEntries: portfolio.cashEntries.filter(isOverride) });
  if (override) return { balance: override.balance, source: 'override', enteredAt: override.enteredAt };
  // Shown even below zero, because the user must see that something is missing.
  return { balance: toCents(cashRecord(portfolio).balance), source: 'records', enteredAt: null };
}

/** Saves a balance the user typed. Over a broker's files it is an override, and only the latest of those is kept. */
export function typeCash(portfolio: Portfolio, entry: CashEntry): Portfolio {
  if (!isCashWorkedOut(portfolio)) return setCash(portfolio, entry);
  const saved = setCash(portfolio, { ...entry, id: OVERRIDE + entry.id });
  return { ...saved, cashEntries: saved.cashEntries.filter((each, index, all) => !isOverride(each) || index === all.length - 1) };
}

/** Goes back to the broker's files. */
export function dropOverride(portfolio: Portfolio): Portfolio {
  const cashEntries = portfolio.cashEntries.filter((entry) => !isOverride(entry));
  return cashEntries.length === portfolio.cashEntries.length ? portfolio : { ...portfolio, cashEntries };
}

/** A copy of a balance under a new id, still an override if it was one. */
export function copyCashEntry(entry: CashEntry, id: string, enteredAt: Timestamp): CashEntry {
  return { ...entry, id: isOverride(entry) ? OVERRIDE + id : id, enteredAt };
}

export function isOverride({ id }: Pick<CashEntry, 'id'>): boolean {
  return id.startsWith(OVERRIDE);
}

/** How much a cash figure from the broker's file can still be trusted. */
export type Freshness = 'fresh' | 'ageing' | 'old';

export interface CashCheck {
  /** To the cent. */
  workedOut: number;
  /** The balance the user typed, less what was worked out. Null when none is in use. */
  outBy: number | null;
  /** Up to when the broker's file covers cash. Null when the records were only typed. */
  fileOn: IsoDate | null;
  freshness: Freshness | null;
}

const DAY = 86_400_000;

/** Sets a typed balance against the records. Null when the records can't say. */
export function checkCash(portfolio: Portfolio, today: IsoDate): CashCheck | null {
  if (!hasCashRecords(portfolio)) return null;
  const workedOut = toCents(cashRecord(portfolio).balance);
  const now = cashNow(portfolio);
  const fileOn = portfolio.cashFileOn;
  const age = fileOn === null ? null : (Date.parse(today) - Date.parse(fileOn)) / DAY;
  return {
    workedOut,
    outBy: now === null || now.source === 'records' ? null : toCents(now.balance - workedOut),
    fileOn,
    freshness: age === null ? null : age < 7 ? 'fresh' : age <= 30 ? 'ageing' : 'old',
  };
}

function toCents(amount: number): number {
  return Math.round(amount * 100) / 100 + 0;
}
