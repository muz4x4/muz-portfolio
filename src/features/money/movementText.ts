import type { MoneySummary, MovementKind } from '../../domain';
import { formatMoney } from '../../ui';

export const KIND_NAMES: Record<MovementKind, string> = {
  'money-in': 'Money in',
  'money-out': 'Money out',
  dividend: 'Dividend',
  other: 'Other',
};

/** The answer in a few words. Null when there isn't enough to check yet. */
export function describeBalance({ gap, isBalanced, moneyIn }: MoneySummary, isHidden: boolean): string | null {
  if (gap === null || moneyIn === 0) return null;
  return isBalanced ? 'It all balances' : `${formatMoney(Math.abs(gap), { decimals: 2, isHidden })} unexplained`;
}
