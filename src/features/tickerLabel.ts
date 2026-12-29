import { isGold, isStockInHome, type Instrument } from '../domain';
import { currencySymbol } from './currencySymbol';

/** The short name for a list. A coin, or a stock followed in Australian dollars, adds its currency, because the same one can be followed in two. */
export function tickerLabel(instrument: Pick<Instrument, 'id' | 'kind' | 'symbol' | 'currency'>): string {
  const { kind, symbol, currency } = instrument;
  return kind === 'crypto' || isStockInHome(instrument) ? `${symbol} ${currencySymbol(currency)}` : symbol;
}

/** Beside a coin's or gold's full name. */
export function describeCoin({ kind, symbol, currency }: Pick<Instrument, 'kind' | 'symbol' | 'currency'>): string {
  return isGold({ kind, symbol }) ? `An ounce, in ${currencySymbol(currency)}` : `In ${currencySymbol(currency)}`;
}
