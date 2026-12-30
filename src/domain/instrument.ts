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

/**
 * A US stock followed in the home currency, as an item of its own beside the stock itself.
 * It is only ever watched: trades always belong to the stock.
 */
export function createStockInHome({ symbol, name }: Pick<Instrument, 'symbol' | 'name'>): Instrument {
  return { ...createInstrument('stock', symbol, name, HOME_CURRENCY), id: homeStockId(instrumentId('stock', symbol)) };
}

export function homeStockId(stockId: string): string {
  return `${stockId}/${HOME_CURRENCY}`;
}

export function isStockInHome({ id, kind, symbol }: Pick<Instrument, 'id' | 'kind' | 'symbol'>): boolean {
  return kind === 'stock' && id === homeStockId(instrumentId('stock', symbol));
}

/** The item whose feed prices this one: the US stock for a stock followed in the home currency, else itself. */
export function pricedFrom(instrument: Instrument): Instrument {
  return isStockInHome(instrument) ? createInstrument('stock', instrument.symbol, instrument.name, 'USD') : instrument;
}

/** What an exchange rate item shows, from the home currency per unit of its other currency. `AUD/USD` is US dollars per A$. */
export function pairPrice({ symbol }: Pick<Instrument, 'symbol'>, homePerUnit: number): number {
  return symbol.startsWith(`${HOME_CURRENCY}/`) ? 1 / homePerUnit : homePerUnit;
}

/**
 * Gold is stored as a coin, priced by the ounce. A kind of its own would stop an older version
 * from opening the data, and everything else about it is the same.
 */
export const GOLD = 'XAU';

export function isGold({ kind, symbol }: Pick<Instrument, 'kind' | 'symbol'>): boolean {
  return kind === 'crypto' && symbol === GOLD;
}

/**
 * A market index, such as the S&P 500. It is a level, not money, so it never has a currency sign, a holding or a value.
 * Stored as a stock whose symbol starts with `^`, which no real ticker does, so an older version still opens the data.
 */
export function createIndicator(symbol: string, name = ''): Instrument {
  return createInstrument('stock', `^${symbol.trim().replace(/^\^/, '')}`, name, 'USD');
}

export function isIndicator({ kind, symbol }: Pick<Instrument, 'kind' | 'symbol'>): boolean {
  return kind === 'stock' && symbol.startsWith('^');
}
