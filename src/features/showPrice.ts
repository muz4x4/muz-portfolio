import { isIndicator, type Instrument } from '../domain';
import { formatMove, formatPrice } from '../ui';
import { currencySymbol } from './currencySymbol';

type PriceUnit = Pick<Instrument, 'kind' | 'symbol' | 'currency'>;

/** A price as the market quotes it, in the instrument's own currency. Values and gains are in the home currency instead. `hasCents` keeps the cents of a dear one. */
export function showPrice(instrument: PriceUnit, price: number, { hasCents = false } = {}): string {
  if (instrument.kind === 'currency') return price.toFixed(4);
  // Beside a level there is no sign to save room for, and its cents are how people know it.
  return isIndicator(instrument) ? formatPrice(price, '', { hasCents: true }) : formatPrice(price, currencySymbol(instrument.currency), { hasCents });
}

/** A change in that price, with its direction. */
export function showPriceMove(instrument: PriceUnit, change: number): string {
  const hasNoSign = instrument.kind === 'currency' || isIndicator(instrument);
  return formatMove(change, { decimals: instrument.kind === 'currency' ? 4 : 2, symbol: hasNoSign ? '' : currencySymbol(instrument.currency) });
}
