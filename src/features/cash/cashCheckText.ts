import type { CashCheck } from '../../domain';
import { formatMoney } from '../../ui';

const DAY = 86_400_000;

export interface CashCheckText {
  /** How far out the balance is, to the cent. Null when it matches, or none was entered. */
  gap: string | null;
  isMatch: boolean;
  /** Such as `more than your files say`. */
  compared: string;
  /** What the figure was worked out from. */
  source: 'your files' | 'your records';
  workedOut: string;
  /** Such as `12 days old`. Null when no broker's file has been loaded. */
  fileAge: string | null;
  /** Worth room on Home. */
  needsAttention: boolean;
  /** The worked-out figure is worth offering. Below zero, something earlier must be missing. */
  canUse: boolean;
}

/** The cash check in words. Every screen that shows it takes them from here. */
export function describeCashCheck({ workedOut, outBy, fileOn, freshness }: CashCheck, today: string, isHidden: boolean): CashCheckText {
  const source = fileOn === null ? 'your records' : 'your files';
  const isOut = outBy !== null && outBy !== 0;
  return {
    gap: isOut ? formatMoney(Math.abs(outBy), { decimals: 2, isHidden }) : null,
    isMatch: outBy === 0,
    compared: `${outBy !== null && outBy < 0 ? 'less' : 'more'} than ${source} say`,
    source,
    workedOut: formatMoney(workedOut, { decimals: 2, isHidden }),
    fileAge: fileOn === null ? null : describeAge(Math.round((Date.parse(today) - Date.parse(fileOn)) / DAY)),
    needsAttention: isOut || freshness === 'ageing' || freshness === 'old',
    canUse: workedOut >= 0 && outBy !== 0,
  };
}

function describeAge(days: number): string {
  if (days < 1) return 'up to date';
  return days === 1 ? '1 day old' : `${days} days old`;
}
