import type { CurrencyCode } from '../domain';

const SYMBOLS: Record<CurrencyCode, string> = { AUD: 'A$', USD: 'US$', CAD: 'C$' };

export function currencySymbol(currency: CurrencyCode): string {
  return SYMBOLS[currency];
}
