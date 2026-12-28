import type { FileTrade } from './importedRecords';

/** The end of a trade's full reference: `1001~1001` in `DEMO1:2221001~1001`. IG's statements print only this much. */
const DEAL_CODE = /\d{1,4}~\d+$/;
const DAY = 86_400_000;

type Deal = Pick<FileTrade, 'side' | 'units' | 'date'> & { totalHome: number | null; reference: string | null };

function dealCode(reference: string | null): string | null {
  return DEAL_CODE.exec(reference?.trim() ?? '')?.[0] ?? null;
}

/** Whether a reference is only a statement's short code, so the trade still waits for the broker's full record. */
export function isDealCode(reference: string | null): boolean {
  return reference !== null && dealCode(reference) === reference.trim();
}

/** Whether a short code is the end of this full reference. */
export function isDealCodeOf(code: string | null, reference: string): boolean {
  return isDealCode(code) && code?.trim() === dealCode(reference);
}

/**
 * Whether a statement's trade is the one another record names in full. Four digits can come round again
 * over the years, so two of these three must agree as well: the stock, the units and A$, and the day.
 */
export function isSameDeal(a: Deal, b: Deal, isSameStock: boolean): boolean {
  if (!isDealCode(a.reference) && !isDealCode(b.reference)) return false;
  if (dealCode(a.reference) !== dealCode(b.reference) || a.side !== b.side) return false;
  const isSameMoney = a.units === b.units && a.totalHome !== null && b.totalHome !== null && Math.abs(a.totalHome - b.totalHome) < 0.005;
  const isSameDay = Math.abs(Date.parse(a.date) - Date.parse(b.date)) <= DAY;
  return [isSameStock, isSameMoney, isSameDay].filter(Boolean).length >= 2;
}

/** A statement puts a 2 in front of the reference that IG's Transactions file gives a payment or dividend. */
export function fromStatementNumber(statementNumber: string): string {
  return statementNumber.slice(1);
}

export function isStatementNumberOf(statementNumber: string | null, reference: string | null): boolean {
  return reference !== null && statementNumber === `2${reference}`;
}
