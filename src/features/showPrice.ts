import type { Instrument } from '../domain';
import { formatPrice } from '../ui';
import { currencySymbol } from './currencySymbol';

/** A price as the market quotes it, in the instrument's own currency. Values and gains are in the home currency instead. */
export function showPrice({ kind, currency }: Pick<Instrument, 'kind' | 'currency'>, price: number): string {
  return kind === 'currency' ? price.toFixed(4) : formatPrice(price, currencySymbol(currency));
}
