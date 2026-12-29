import type { Trade } from './types';

/**
 * IG's statements print only the last 9 characters of a trade's full reference: `1001~1001` for
 * `DEMO1:2221001~1001`, but `001~10001` for `DEMO1:2220001~10001`, which ends in a longer number.
 */
const DEAL_CODE = /^\d+~\d+$/;
const CODE_LENGTH = 9;
const DAY = 86_400_000;

type Deal = Pick<Trade, 'side' | 'units' | 'date'> & { totalHome: number | null; reference: string | null };

/** Whether a reference is only a statement's short code, so the trade still waits for the broker's full record. */
export function isDealCode(reference: string | null): boolean {
  const code = reference?.trim() ?? '';
  return code.length <= CODE_LENGTH && DEAL_CODE.test(code);
}

/** Whether a short code is the end of this full reference. */
export function isDealCodeOf(code: string | null, reference: string): boolean {
  return code !== null && isDealCode(code) && reference.trim().endsWith(code.trim());
}

/**
 * Whether a statement's trade is the one another record names in full. So few digits can come round again
 * over the years, so two of these three must agree as well: the stock, the units and A$, and the day.
 */
export function isSameDeal(a: Deal, b: Deal, isSameStock: boolean): boolean {
  const isSameCode = isDealCodeOf(a.reference, b.reference ?? '') || isDealCodeOf(b.reference, a.reference ?? '');
  if (!isSameCode || a.side !== b.side) return false;
  const isSameMoney = a.units === b.units && a.totalHome !== null && b.totalHome !== null && Math.abs(a.totalHome - b.totalHome) < 0.005;
  const isSameDay = Math.abs(Date.parse(a.date) - Date.parse(b.date)) <= DAY;
  return [isSameStock, isSameMoney, isSameDay].filter(Boolean).length >= 2;
}

/** A statement puts one digit in front of the reference that IG's Transactions file gives: a 6 for a deposit, and a 2 for a payment or dividend. */
const STATEMENT_DIGITS = ['2', '6'];

export function fromStatementNumber(statementNumber: string): string {
  return statementNumber.slice(1);
}

/** The Transactions file's own references have only 8 digits. */
export function isStatementNumber(reference: string | null): boolean {
  return /^[26]\d{8}$/.test(reference ?? '');
}

export function isStatementNumberOf(statementNumber: string | null, reference: string | null): boolean {
  return reference !== null && STATEMENT_DIGITS.some((digit) => statementNumber === `${digit}${reference}`);
}
