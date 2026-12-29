import { describe, expect, it } from 'vitest';
import { PORTFOLIO_FORMAT, readPortfolio } from './portfolioFormat';
import { UnreadableDataError } from './savedFields';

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

/** Version 0.4.0 added the date of the broker's cash file. */
const FORMAT_3 = { ...FORMAT_2, cashFileOn: '2026-01-08' };

/** What every upgrade to format 5 adds. */
const withSplits = <T extends { changes: object }>(older: T) => ({ ...older, splits: [], changes: { ...older.changes, splits: {}, deletedSplits: {} } });
/** And to format 6. */
const withAssets = <T extends { changes: object }>(older: T) => (
  { ...older, assets: [], valuations: [], assetOrder: [], changes: { ...older.changes, assets: {}, deletedAssets: {}, valuations: {}, deletedValuations: {}, assetOrder: null } }
);
const upgraded = <T extends { changes: object }>(older: T) => withAssets(withSplits(older));

const changed = (change: (copy: typeof FORMAT_2) => void) => {
  const copy = structuredClone(FORMAT_2);
  change(copy);
  return copy;
};
const first = <T>(list: T[]): T => list[0] as T;

describe('readPortfolio', () => {
  it('opens data saved by version 0.1.0', () => {
    expect(readPortfolio(1, FORMAT_1)).toEqual(upgraded({
      ...FORMAT_2, movements: [], brokerNames: {}, cashFileOn: null, removedTrades: {}, changes: { ...FORMAT_1.changes, movements: {}, deletedMovements: {} },
    }));
  });

  it('still opens an item in C$, which the app no longer offers', () => {
    const inCad = {
      'stock:DEMB.TO': { id: 'stock:DEMB.TO', kind: 'stock', symbol: 'DEMB.TO', name: 'Demo listed elsewhere', currency: 'CAD', priceSource: 'typed' },
      'currency:AUD/CAD': { id: 'currency:AUD/CAD', kind: 'currency', symbol: 'AUD/CAD', name: 'AUD/CAD', currency: 'CAD', priceSource: 'feed' },
    };
    const saved = { ...FORMAT_1, instruments: { ...FORMAT_1.instruments, ...inCad }, watchlist: ['stock:DEMB.TO', 'currency:AUD/CAD'] };
    expect(readPortfolio(1, saved)).toMatchObject({ instruments: inCad, watchlist: saved.watchlist });
  });

  it('opens data saved by version 0.3.0', () => {
    expect(readPortfolio(2, FORMAT_2)).toEqual(upgraded({ ...FORMAT_2, cashFileOn: null, removedTrades: {} }));
  });

  it('dates an earlier cash file by its newest line, and ignores lines from Yahoo', () => {
    const line = { ...first(FORMAT_2.movements), reference: 'DEMO-2' };
    const movements = [{ ...line, id: 'x', date: '2026-01-09' }, { ...line, id: 'y', date: '2026-01-03' }, { ...line, id: 'z', date: '2026-01-20', reference: null }];
    expect(readPortfolio(2, { ...FORMAT_2, movements }).cashFileOn).toBe('2026-01-09');
  });

  it('opens data saved by version 0.4.0', () => {
    expect(readPortfolio(3, FORMAT_3)).toEqual(upgraded({ ...FORMAT_3, removedTrades: {} }));
    expect(() => readPortfolio(3, FORMAT_2)).toThrow(UnreadableDataError);
  });

  it('keeps what a broker’s file gave, and refuses it damaged', () => {
    const [opening, sale] = [first(FORMAT_3.trades), FORMAT_3.trades[1]];
    const original = { side: 'opening', units: 90, priceEach: 9, totalHome: 900, date: '2026-01-04', reference: 'DEMO-9' };
    const format4 = { ...FORMAT_3, trades: [{ ...opening, source: 'file', original }, sale], removedTrades: { gone: { trade: { ...sale, id: 'gone' }, instrument: FORMAT_3.instruments['stock:DEMO1'] } } };
    expect(readPortfolio(4, format4)).toEqual(upgraded(format4));
    expect(() => readPortfolio(4, FORMAT_3)).toThrow(UnreadableDataError);
    expect(() => readPortfolio(4, { ...format4, trades: [{ ...opening, original: { ...original, units: 0 } }, sale] })).toThrow(UnreadableDataError);
  });

  it('keeps splits, checks sales against them, and refuses a damaged one', () => {
    const split = { id: 'split:stock:DEMO1:2026-01-06', instrumentId: 'stock:DEMO1', date: '2026-01-06', newUnits: 10, oldUnits: 1, enteredAt: 9 };
    const [opening, sale] = FORMAT_3.trades;
    const format5 = withSplits({ ...FORMAT_3, removedTrades: {}, trades: [opening, { ...sale, units: 900 }] });
    const saved = { ...format5, splits: [split], changes: { ...format5.changes, splits: { [split.id]: 9 } } };
    expect(readPortfolio(5, saved)).toEqual(withAssets(saved));
    expect(() => readPortfolio(5, format5)).toThrow(/larger than the holding/);
    for (const wrong of [{ newUnits: 0 }, { oldUnits: 0 }, { newUnits: -1 }, { date: 'soon' }]) {
      expect(() => readPortfolio(5, { ...saved, splits: [{ ...split, ...wrong }] })).toThrow(UnreadableDataError);
    }
    expect(() => readPortfolio(5, { ...FORMAT_3, removedTrades: {} })).toThrow(UnreadableDataError);
  });

  it('keeps assets and their valuations, those of a deleted asset too, and refuses damaged ones', () => {
    const format6 = upgraded({ ...FORMAT_3, removedTrades: {} });
    const valuation = { id: 'v', assetId: 'car', date: '2026-01-06', value: 5000, comment: 'Demo estimate', enteredAt: 9 };
    const saved = {
      ...format6, assets: [{ id: 'car', name: 'Car', enteredAt: 8 }], valuations: [valuation, { ...valuation, id: 'w', assetId: 'gone', comment: null }], assetOrder: ['gone', 'car'],
      changes: { ...format6.changes, assets: { car: 8 }, deletedAssets: { gone: 9 }, valuations: { v: 9, w: 9 }, assetOrder: 10 },
    };
    expect(readPortfolio(6, saved)).toEqual(saved);
    for (const wrong of [{ value: -1 }, { value: 'much' }, { date: 'soon' }, { assetId: 1 }, { comment: undefined }]) {
      expect(() => readPortfolio(6, { ...saved, valuations: [{ ...valuation, ...wrong }] })).toThrow(UnreadableDataError);
    }
    expect(() => readPortfolio(6, { ...saved, assets: [{ id: 'car' }] })).toThrow(UnreadableDataError);
    expect(() => readPortfolio(6, withSplits({ ...FORMAT_3, removedTrades: {} }))).toThrow(UnreadableDataError);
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
