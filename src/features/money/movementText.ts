import type { MoneySummary, MovementKind } from '../../domain';
import { formatMoney } from '../../ui';

export const KIND_NAMES: Record<MovementKind, string> = {
  'money-in': 'Money in',
  'money-out': 'Money out',
  dividend: 'Dividend',
  other: 'Other',
};

/** The answer in a few words, or just the totals where cash comes from the same entries and so proves nothing. Null when there isn't enough to check yet. */
export function describeBalance({ gap, isBalanced, moneyIn, moneyOut, isCashWorkedOut }: MoneySummary, isHidden: boolean): string | null {
  if (isCashWorkedOut) return `${formatMoney(moneyIn, { isHidden })} in, ${formatMoney(moneyOut, { isHidden })} out`;
  if (gap === null || moneyIn === 0) return null;
  return isBalanced ? 'It all balances' : `${formatMoney(Math.abs(gap), { decimals: 2, isHidden })} unexplained`;
}
