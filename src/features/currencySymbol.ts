import type { CurrencyCode } from '../domain';

/** What a new item can be priced in. C$ is no longer offered, but data saved with it, and Yahoo's files, still open and are worked out right. */
export const OFFERED_CURRENCIES: readonly CurrencyCode[] = ['USD', 'AUD'];

/** The home currency is plain `$`, and every other one is marked. */
const SYMBOLS: Record<CurrencyCode, string> = { AUD: '$', USD: 'US$', CAD: 'C$' };

export function currencySymbol(currency: CurrencyCode): string {
  return SYMBOLS[currency];
}

/** Marks the home currency too, for naming one of two versions of the same thing, such as Bitcoin in US$ and in A$. Never for an amount. */
export function currencyName(currency: CurrencyCode): string {
  return currency === 'AUD' ? 'A$' : currencySymbol(currency);
}
