import { isIsoDate, localDate } from './dates';
import { latestCash } from './portfolio';
import { parseAmount } from './tradeEntry';
import type { IsoDate, Movement, MovementKind, Portfolio } from './types';

/** Whether a movement added to cash or took from it. */
export type MovementDirection = 'added' | 'taken';

/** A money in or out form as typed, before it is checked. */
export interface MovementEntry {
  kind: MovementKind;
  direction: MovementDirection;
  /** Always typed without a sign. The direction gives it one. */
  amount: string;
  date: string;
  note: string;
}

export type MovementValues = Pick<Movement, 'kind' | 'amount' | 'date' | 'note'>;
export type MovementProblems = Partial<Record<keyof MovementEntry, string>>;
export type MovementEntryResult = { ok: true; values: MovementValues } | { ok: false; problems: MovementProblems };

const USUAL_DIRECTION: Partial<Record<MovementKind, MovementDirection>> = { 'money-in': 'added', 'money-out': 'taken', dividend: 'added' };

export function emptyMovementEntry(kind: MovementKind, today: IsoDate): MovementEntry {
  return { kind, direction: USUAL_DIRECTION[kind] ?? 'taken', amount: '', date: today, note: '' };
}

export function movementEntryOf({ kind, amount, date, note }: Movement): MovementEntry {
  return { kind, direction: amount < 0 ? 'taken' : 'added', amount: String(Math.abs(amount)), date, note: note ?? '' };
}

/** Picking a kind also picks its direction. "Other" can go either way, so it keeps the one it had. */
export function withKind(entry: MovementEntry, kind: MovementKind): MovementEntry {
  return { ...entry, kind, direction: USUAL_DIRECTION[kind] ?? entry.direction };
}

/** A broker's file can hold a dividend that was taken back. Then the direction must show, or saving would hide it. */
export function needsDirection({ kind, direction }: MovementEntry): boolean {
  return USUAL_DIRECTION[kind] !== direction;
}

export function readMovementEntry(entry: MovementEntry, today: IsoDate): MovementEntryResult {
  const problems: MovementProblems = {};
  const amount = parseAmount(entry.amount);
  if (!amount) problems.amount = 'Enter an amount, such as 2,000.';

  if (!isIsoDate(entry.date)) problems.date = 'Pick a date.';
  else if (entry.date > today) problems.date = 'The date can’t be in the future.';

  if (!amount || Object.keys(problems).length > 0) return { ok: false, problems };
  return {
    ok: true,
    values: { kind: entry.kind, amount: entry.direction === 'taken' ? -amount : amount, date: entry.date, note: entry.note.trim() || null },
  };
}

/** True when cash was last set on a later day, so the balance probably includes this already. */
export function isCashSetAfter(portfolio: Portfolio, date: IsoDate): boolean {
  const cash = latestCash(portfolio);
  return cash !== null && date < localDate(cash.enteredAt);
}
