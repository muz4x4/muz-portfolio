import { addDays, cashRecord, latestCash, type IsoDate, type Movement, type Portfolio, type Timestamp, type Trade } from '../domain';
import type { FileMovement, FileTrade, StatementFile } from './importedRecords';
import { FROM_SLIP } from './slip';

/** Every statement chosen together, each counted once. */
export interface StatementContents {
  trades: FileTrade[];
  movements: FileMovement[];
  /** The newest one's closing cash, and when it was printed. */
  closing: number;
  printedAt: Timestamp;
  printedOn: IsoDate;
}

export function combineStatements(files: readonly StatementFile[]): { statements: StatementContents | null; warnings: string[] } {
  // The same one can be chosen under two names.
  const each = [...new Map(files.map((file) => [JSON.stringify(file), file])).values()].sort((a, b) => a.printedAt - b.printedAt);
  const newest = each.at(-1);
  if (!newest) return { statements: null, warnings: [] };
  const warnings = each.flatMap((file, index) => {
    const before = each[index - 1];
    return !before || toCents(before.closing) === toCents(file.opening) ? []
      : [`Your statements of ${showDate(before.printedOn)} and ${showDate(file.printedOn)} don’t join up, so one between them seems to be missing.`];
  });
  const { closing, printedAt, printedOn } = newest;
  return {
    statements: { trades: each.flatMap((file) => file.trades), movements: each.flatMap((file) => file.movements), closing, printedAt, printedOn },
    warnings,
  };
}

export interface StatementCash {
  /** The statement's closing cash, less what the records come to. */
  outBy: number;
  /** How far the broker's records now go. Unchanged unless the statement proves nothing is missing. */
  cashFileOn: IsoDate | null;
  /** Whether the user has typed a balance since it was printed. */
  isTypedSince: boolean;
}

/** What the newest statement says about cash, once everything is loaded. Null when something here is newer than it. */
export function checkStatement(portfolio: Portfolio, { closing, printedAt, printedOn }: StatementContents): StatementCash | null {
  // It is printed early in the morning, so the day before is the last one it covers in full.
  const covers = addDays(printedOn, -1);
  const isNewer = (record: Trade | Movement) => ((record.source === 'file' && record.reference !== null) || record.id.startsWith(FROM_SLIP) ? record.enteredAt > printedAt : record.date > covers);
  if ((portfolio.cashFileOn ?? '') > covers || portfolio.movements.some(isNewer)) return null;
  if (portfolio.trades.some((trade) => trade.side !== 'opening' && isNewer(trade))) return null;
  const outBy = toCents(closing - cashRecord(portfolio).balance);
  const latest = latestCash(portfolio);
  return {
    outBy,
    cashFileOn: portfolio.cashFileOn !== null && outBy === 0 ? covers : portfolio.cashFileOn,
    isTypedSince: latest !== null && latest.enteredAt > printedAt && !latest.id.startsWith(IMPORTED_CASH),
  };
}

/** Starts the id of every cash balance that came from a file. */
export const IMPORTED_CASH = 'import:';

/** `31/01/2026`, as the broker's own page shows it. */
export function showDate(date: string): string {
  return date.split('-').reverse().join('/');
}

export function toCents(amount: number): number {
  return Math.round(amount * 100) / 100 + 0;
}
