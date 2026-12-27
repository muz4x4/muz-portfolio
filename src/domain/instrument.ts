import type { CurrencyCode, Instrument, InstrumentKind } from './types';

/** The currency every total is shown in. The only place it is set. */
export const HOME_CURRENCY: CurrencyCode = 'AUD';

export const CURRENCIES: readonly CurrencyCode[] = ['AUD', 'USD', 'CAD'];

export function instrumentId(kind: InstrumentKind, symbol: string): string {
  return `${kind}:${symbol.trim().toUpperCase()}`;
}

export function createInstrument(
  kind: InstrumentKind,
  symbol: string,
  name: string,
  currency: CurrencyCode,
  priceSource: Instrument['priceSource'] = 'feed',
): Instrument {
  const tidy = symbol.trim().toUpperCase();
  return { id: instrumentId(kind, tidy), kind, symbol: tidy, name: name.trim() || tidy, currency, priceSource };
}
