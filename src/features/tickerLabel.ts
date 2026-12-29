import type { Instrument } from '../domain';
import { currencySymbol } from './currencySymbol';

/** The short name for a list. A coin adds its currency, because the same coin can be followed in two. */
export function tickerLabel({ kind, symbol, currency }: Pick<Instrument, 'kind' | 'symbol' | 'currency'>): string {
  return kind === 'crypto' ? `${symbol} ${currencySymbol(currency)}` : symbol;
}
