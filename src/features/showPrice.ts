import type { Instrument } from '../domain';
import { formatPrice } from '../ui';
import { currencySymbol } from './currencySymbol';

/** A price as the market quotes it, in the instrument's own currency. Values and gains are in the home currency instead. */
export function showPrice({ kind, currency }: Pick<Instrument, 'kind' | 'currency'>, price: number): string {
  return kind === 'currency' ? price.toFixed(4) : formatPrice(price, currencySymbol(currency));
}

/** Splits a price such as US$10.00 into its currency and its figure, so a large one can show the currency small. */
export function splitPrice(price: string): { unit: string; figure: string } {
  const [, unit = '', figure = price] = /^([^\d]*\$)(.*)$/.exec(price) ?? [];
  return { unit, figure };
}
