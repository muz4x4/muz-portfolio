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

/**
 * A coin priced in one currency. Each currency is an item of its own, so both can be followed at once.
 * The home currency keeps the plain id, which is what coins had when it was the only choice.
 */
export function createCoin(symbol: string, name: string, currency: CurrencyCode): Instrument {
  const coin = createInstrument('crypto', symbol, name, currency);
  return currency === HOME_CURRENCY ? coin : { ...coin, id: instrumentId('crypto', `${symbol}/${currency}`) };
}

/** What an exchange rate item shows, from the home currency per unit of its other currency. `AUD/USD` is US dollars per A$. */
export function pairPrice({ symbol }: Pick<Instrument, 'symbol'>, homePerUnit: number): number {
  return symbol.startsWith(`${HOME_CURRENCY}/`) ? 1 / homePerUnit : homePerUnit;
}
