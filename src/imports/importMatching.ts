import type { Movement, Trade } from '../domain';

/** Something only the user can say. A yes means the file's version is used, except where noted. */
export type ImportQuestion =
  /** Is this saved trade the same one as in the file? No keeps both. */
  | { id: string; kind: 'same-trade'; saved: Trade; incoming: Trade }
  /** A slip matches this one in all but its reference. Yes skips the slip, no keeps both. */
  | { id: string; kind: 'slip-again'; saved: Trade; incoming: Trade }
  /** The saved one came from a file and now differs. No keeps the saved one. */
  | { id: string; kind: 'changed-trade'; saved: Trade; incoming: Trade }
  /** The file holds the buys behind a position the user typed as already held. No keeps the typed one and leaves those trades out. */
  | { id: string; kind: 'opening'; saved: Trade; incoming: Trade[] }
  /** A statement's or a slip's trades may already be counted in a position typed as already held. Yes leaves them out, no adds them. */
  | { id: string; kind: 'in-opening'; saved: Trade; incoming: Trade[] }
  /** Trades and cash loaded from Yahoo that the broker's files don't explain. Yes removes them, no keeps them all. */
  | { id: string; kind: 'yahoo'; trades: Trade[]; movements: Movement[] }
  | { id: string; kind: 'same-movement' | 'changed-movement'; saved: Movement; incoming: Movement };

const DAY = 86_400_000;

/** The slip, the file and other records can disagree by a day, because of time zones. */
export const SAME_DAY = 1;

/** Close enough to be worth asking about. */
export const NEAR_DAYS = 7;

export type Ask = (question: ImportQuestion) => boolean;

export interface Merged<T> {
  records: T[];
  /** The ids of saved records the files hold just the same. */
  unchanged: Set<string>;
}

/** Loaded from Yahoo, and not since matched to the broker's own record. */
export function isYahoos({ source, reference }: Trade | Movement): boolean {
  return source === 'file' && reference === null;
}

export function daysApart(a: { date: string }, b: { date: string }): number {
  return Math.abs(Date.parse(a.date) - Date.parse(b.date)) / DAY;
}

/** The same trade, although nothing but its details says so. */
export function isSureMatch(a: Trade, b: Trade): boolean {
  return a.instrumentId === b.instrumentId && a.side === b.side && a.units === b.units && daysApart(a, b) <= SAME_DAY
    && (isClose(a.priceEach, b.priceEach, 0.005) || isClose(a.totalHome, b.totalHome, 0.03));
}

export function isClose(a: number | null, b: number | null, share: number): boolean {
  return a !== null && b !== null && Math.abs(a - b) <= share * Math.max(Math.abs(a), Math.abs(b));
}
