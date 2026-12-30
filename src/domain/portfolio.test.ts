import { describe, expect, it } from 'vitest';
import { createIndicator, createInstrument } from './instrument';
import {
  addToWatchlist, deleteTrade, deleteTrades, EMPTY_PORTFOLIO, latestCash, moveInWatchlist, removeFromWatchlist, saveTrade, setCash, setTypedPrice, splitWatchlist,
} from './portfolio';
import type { Portfolio, Trade } from './types';

const demo = createInstrument('stock', 'demo1', 'Demo Company 1', 'USD');
const buy: Trade = { id: 'a', instrumentId: demo.id, side: 'buy', units: 10, priceEach: 7, totalHome: 100, date: '2026-01-01', reference: 'R1', source: 'typed', enteredAt: 1 };
const sell: Trade = { ...buy, id: 'b', side: 'sell', units: 4, date: '2026-01-02', reference: null, enteredAt: 2 };

function must(result: ReturnType<typeof saveTrade>): Portfolio {
  if (!result.ok) throw new Error(result.problem);
  return result.portfolio;
}

describe('saveTrade', () => {
  it('adds a trade and its instrument, and leaves cash alone', () => {
    const portfolio = must(saveTrade(EMPTY_PORTFOLIO, demo, buy));
    expect(portfolio.trades).toEqual([buy]);
    expect(portfolio.instruments[demo.id]?.symbol).toBe('DEMO1');
    expect(portfolio.cashEntries).toEqual([]);
  });
  it('replaces a trade with the same id', () => {
    const portfolio = must(saveTrade(must(saveTrade(EMPTY_PORTFOLIO, demo, buy)), demo, { ...buy, units: 12 }));
    expect(portfolio.trades).toHaveLength(1);
    expect(portfolio.trades[0]?.units).toBe(12);
  });
  it('refuses a duplicate reference and a sale of more than is held', () => {
    const portfolio = must(saveTrade(EMPTY_PORTFOLIO, demo, buy));
    expect(saveTrade(portfolio, demo, { ...buy, id: 'c' })).toMatchObject({ ok: false, problem: expect.stringContaining('already') });
    expect(saveTrade(portfolio, demo, { ...sell, units: 11 })).toMatchObject({ ok: false, problem: expect.stringContaining('10') });
  });
  it('never changes the portfolio it was given', () => {
    saveTrade(EMPTY_PORTFOLIO, demo, buy);
    expect(EMPTY_PORTFOLIO.trades).toEqual([]);
  });
});

describe('deleteTrades', () => {
  const both = must(saveTrade(must(saveTrade(EMPTY_PORTFOLIO, demo, buy)), demo, sell));
  it('deletes a buy and the sale that needed it together, whichever was picked first', () => {
    for (const ids of [['a', 'b'], ['b', 'a']]) expect(must(deleteTrades(both, ids))).toMatchObject({ trades: [], instruments: {} });
  });
  it('deletes none if what is left would sell more than was held', () => {
    const more = must(saveTrade(both, demo, { ...buy, id: 'c', units: 1, date: '2026-01-03', reference: null }));
    expect(deleteTrades(more, ['c', 'a'])).toMatchObject({ ok: false });
    expect(more.trades).toHaveLength(3);
  });
});

describe('deleteTrade', () => {
  const portfolio = must(saveTrade(must(saveTrade(EMPTY_PORTFOLIO, demo, buy)), demo, sell));
  it('refuses to delete a buy that a later sale depends on', () => {
    expect(deleteTrade(portfolio, 'a').ok).toBe(false);
  });
  it('drops the instrument when nothing refers to it any more', () => {
    const empty = must(deleteTrade(must(deleteTrade(portfolio, 'b')), 'a'));
    expect(empty.instruments).toEqual({});
  });
  it('keeps the instrument while it is watched', () => {
    const watched = addToWatchlist(portfolio, demo);
    expect(must(deleteTrade(must(deleteTrade(watched, 'b')), 'a')).instruments[demo.id]).toBeDefined();
  });
});

describe('watchlist', () => {
  const other = createInstrument('crypto', 'DEMO', 'Demo Coin', 'AUD');
  const list = addToWatchlist(addToWatchlist(EMPTY_PORTFOLIO, demo), other);
  it('adds each item once', () => expect(addToWatchlist(list, demo).watchlist).toEqual([demo.id, other.id]));
  it('moves an item and stops at the ends', () => {
    expect(moveInWatchlist(list, other.id, -1).watchlist).toEqual([other.id, demo.id]);
    expect(moveInWatchlist(list, demo.id, -1).watchlist).toEqual([demo.id, other.id]);
  });
  it('orders indicators apart from prices, whichever way they were added', () => {
    const [vix, index] = [createIndicator('^demovix'), createIndicator('DEMO500')];
    const mixed = [vix, demo, index, other].reduce(addToWatchlist, EMPTY_PORTFOLIO);
    const moved = moveInWatchlist(mixed, index.id, -1);
    expect(splitWatchlist(moved)).toEqual({ prices: [demo, other], indicators: [index, vix] });
    expect(moveInWatchlist(moved, demo.id, 1).watchlist).toEqual([index.id, other.id, vix.id, demo.id]);
    expect(moveInWatchlist(moved, vix.id, 1)).toBe(moved);
  });
  it('removes an item but keeps a stock that has trades', () => {
    const held = must(saveTrade(list, demo, buy));
    expect(removeFromWatchlist(held, demo.id)).toMatchObject({ watchlist: [other.id], instruments: { [demo.id]: demo } });
    expect(removeFromWatchlist(list, demo.id).instruments[demo.id]).toBeUndefined();
  });
});

describe('cash and typed prices', () => {
  it('keeps every past balance and reports the newest', () => {
    const portfolio = setCash(setCash(EMPTY_PORTFOLIO, { id: '1', balance: 5, enteredAt: 1, note: null }), { id: '2', balance: 9, enteredAt: 2, note: null });
    expect(portfolio.cashEntries).toHaveLength(2);
    expect(latestCash(portfolio)?.balance).toBe(9);
  });
  it('records a price typed by hand', () => {
    expect(setTypedPrice(EMPTY_PORTFOLIO, demo.id, { price: 2, enteredAt: 3 }).typedPrices[demo.id]?.price).toBe(2);
  });
});
