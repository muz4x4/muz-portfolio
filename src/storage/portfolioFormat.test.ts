import { describe, expect, it } from 'vitest';
import { PORTFOLIO_FORMAT, readPortfolio, UnreadableDataError } from './portfolioFormat';

/** Saved by version 0.1.0. Never edit it: later versions must always open it. */
const FORMAT_1 = {
  instruments: {
    'stock:DEMO1': { id: 'stock:DEMO1', kind: 'stock', symbol: 'DEMO1', name: 'Demo Company 1', currency: 'USD', priceSource: 'feed' },
    'currency:AUD/USD': { id: 'currency:AUD/USD', kind: 'currency', symbol: 'AUD/USD', name: 'AUD/USD', currency: 'USD', priceSource: 'feed' },
  },
  trades: [
    { id: 'a', instrumentId: 'stock:DEMO1', side: 'opening', units: 100, priceEach: null, totalHome: 1000, date: '2026-01-05', reference: null, enteredAt: 1 },
    { id: 'b', instrumentId: 'stock:DEMO1', side: 'sell', units: 10, priceEach: 9.5, totalHome: 120, date: '2026-01-06', reference: 'DEMO-1', enteredAt: 2 },
  ],
  cashEntries: [{ id: 'c', balance: 500, enteredAt: 3, note: 'After selling' }],
  watchlist: ['currency:AUD/USD'],
  typedPrices: { 'stock:DEMO1': { price: 10, enteredAt: 4 } },
  changes: { trades: { a: 1, b: 2 }, deletedTrades: { z: 2 }, watchlist: 5 },
};

/** The same data as version 0.3.0 saves it, with the parts it added. Never edit it either. */
const FORMAT_2 = {
  ...FORMAT_1,
  trades: FORMAT_1.trades.map((trade) => ({ ...trade, source: 'typed' })),
  movements: [{ id: 'm', kind: 'money-out', amount: -50, date: '2026-01-07', note: 'Made-up payment', reference: null, source: 'file', enteredAt: 6 }],
  brokerNames: { 'Demo Company 1 Inc': 'stock:DEMO1' },
  changes: { ...FORMAT_1.changes, movements: { m: 6 }, deletedMovements: { n: 7 } },
};

const changed = (change: (copy: typeof FORMAT_2) => void) => {
  const copy = structuredClone(FORMAT_2);
  change(copy);
  return copy;
};
const first = <T>(list: T[]): T => list[0] as T;

describe('readPortfolio', () => {
  it('opens data saved by version 0.1.0', () => {
    expect(readPortfolio(1, FORMAT_1)).toEqual({
      ...FORMAT_2, movements: [], brokerNames: {}, changes: { ...FORMAT_1.changes, movements: {}, deletedMovements: {} },
    });
  });

  it('opens data saved by version 0.3.0', () => {
    expect(readPortfolio(2, FORMAT_2)).toEqual(FORMAT_2);
  });

  it('says so when a newer version of the app saved the data', () => {
    expect(() => readPortfolio(PORTFOLIO_FORMAT + 1, FORMAT_1)).toThrow(/newer version/);
  });

  it.each([
    ['not an object', 'nonsense'],
    ['a missing list', { ...FORMAT_2, trades: undefined }],
    ['units that are not a number', changed((c) => { first(c.trades).units = 'ten' as never; })],
    ['units below zero', changed((c) => { first(c.trades).units = -1; })],
    ['a missing change log', { ...FORMAT_2, changes: undefined }],
    ['an unknown side', changed((c) => { first(c.trades).side = 'gift'; })],
    ['an impossible date', changed((c) => { first(c.trades).date = '2026-02-31'; })],
    ['a trade in an unknown stock', changed((c) => { first(c.trades).instrumentId = 'stock:NONE'; })],
    ['an unknown watched item', { ...FORMAT_2, watchlist: ['stock:NONE'] }],
    ['a sale of more than is held', changed((c) => { first(c.trades).units = 5; })],
    ['a broker name for an unknown stock', { ...FORMAT_2, brokerNames: { Demo: 'stock:NONE' } }],
    ['a movement of an unknown kind', changed((c) => { first(c.movements).kind = 'gift'; })],
  ])('refuses %s', (_name, value) => {
    expect(() => readPortfolio(2, value)).toThrow(UnreadableDataError);
  });
});
