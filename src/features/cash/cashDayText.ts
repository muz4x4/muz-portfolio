import type { CashDay, Instrument } from '../../domain';
import { KIND_NAMES } from '../money/movementText';

const MOST_NAMED = 2;

/** Why cash changed on a day, such as `Bought DEMO1, Dividend and 3 more`. */
export function describeCashDay({ movements, trades }: Pick<CashDay, 'movements' | 'trades'>, instruments: Readonly<Record<string, Instrument>>): string {
  const reasons = new Set([
    ...trades.map(({ side, instrumentId }) => `${side === 'sell' ? 'Sold' : 'Bought'} ${instruments[instrumentId]?.symbol ?? 'a stock'}`),
    ...movements.map(({ kind }) => KIND_NAMES[kind]),
  ]);
  const named = [...reasons].slice(0, MOST_NAMED);
  const more = reasons.size - named.length;
  return more > 0 ? `${named.join(', ')} and ${more} more` : named.join(' and ');
}
