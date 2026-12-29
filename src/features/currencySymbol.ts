import type { CurrencyCode } from '../domain';

/** The home currency is plain `$`, and every other one is marked. */
const SYMBOLS: Record<CurrencyCode, string> = { AUD: '$', USD: 'US$', CAD: 'C$' };

export function currencySymbol(currency: CurrencyCode): string {
  return SYMBOLS[currency];
}
