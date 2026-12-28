import { parseAmount } from '../../domain';
import { formatMoney } from '../../ui';

/** What is in the cash box, and a button that says exactly what saving it would do. */
export function readCash(text: string): { balance: number | null; action: string } {
  const balance = parseAmount(text);
  if (balance === null) return { balance, action: 'Save cash' };
  if (balance === 0) return { balance, action: `Save ${formatMoney(0)}: I hold no cash` };
  return { balance, action: `Save ${formatMoney(balance, { decimals: Number.isInteger(balance) ? 0 : 2 })} as my cash` };
}
