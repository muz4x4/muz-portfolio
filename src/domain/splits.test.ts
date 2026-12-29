import { describe, expect, it } from 'vitest';
import { closeOn } from './dailySeries';
import { createInstrument } from './instrument';
import { exchangeTime } from './marketHours';
import { deleteSplit, EMPTY_PORTFOLIO, saveSplit, saveTrade, type EditResult } from './portfolio';
import { currentPoint, dailyHistory, splitProfit } from './portfolioHistory';
import { positionOf, summarise, type MarketView } from './portfolioSummary';
import { readSplitEntry } from './splitEntry';
import { restateCloses, restatePoints, restateQuote, splitId } from './splits';
import { suggestSplit } from './splitSuggestion';
import { listSold } from './soldStocks';
import type { DailyClose, Portfolio, Quote, StockSplit, Trade } from './types';

const demo = createInstrument('stock', 'DEMO1', 'Demo Company 1', 'USD');
const SPLIT_DAY = '2026-03-04';
const split = (newUnits: number, oldUnits: number, date = SPLIT_DAY): StockSplit => ({ id: splitId(demo.id, date), instrumentId: demo.id, date, newUnits, oldUnits, enteredAt: 1 });
const trade = (id: string, side: Trade['side'], units: number, priceEach: number, date: string): Trade =>
  ({ id, instrumentId: demo.id, side, units, priceEach, totalHome: units * priceEach * 2, date, reference: null, source: 'file', enteredAt: 1 });
const must = (result: EditResult): Portfolio => {
  if (!result.ok) throw new Error(result.problem);
  return result.portfolio;
};
const portfolioOf = (...trades: Trade[]) => trades.reduce((portfolio, item) => must(saveTrade(portfolio, demo, item)), EMPTY_PORTFOLIO);
const quote = (price: number, date: string, more: Partial<Quote> = {}): Quote => ({ price, time: exchangeTime(date, 12, 0), previousClose: null, delivery: 'live', extended: null, ...more });
const closes = (...list: [string, number][]): DailyClose[] => list.map(([date, close]) => ({ date, close }));

/** The same company value on every day: $100 before the split, and what that comes to after. One US dollar is A$2. */
describe.each([['a 10-for-1 split', 10, 1], ['a 1-for-10 reverse split', 1, 10], ['a 3-for-2 split', 3, 2], ['a 1-for-3 reverse split', 1, 3]])('%s', (_name, newUnits, oldUnits) => {
  const ratio = newUnits / oldUnits;
  const before = portfolioOf(trade('a', 'buy', 90, 80, '2026-02-02'), trade('b', 'sell', 30, 90, '2026-02-10'));
  const after = must(saveSplit(before, split(newUnits, oldUnits)));
  const restated = closes(['2026-02-02', 80 / ratio], ['2026-02-10', 90 / ratio], ['2026-03-03', 100 / ratio], [SPLIT_DAY, 100 / ratio], ['2026-03-05', 100 / ratio]);
  const market: MarketView = {
    quoteOf: () => quote(100 / ratio, '2026-03-06', { previousClose: 100 / ratio }), rateOf: () => 2, rateOn: () => 2,
    historyOf: () => ({ currency: 'USD', closes: restated }),
  };

  it('changes the units and the average price, and never the cost or the profit', () => {
    const [was, now] = [positionOf(before, demo.id), positionOf(after, demo.id)];
    expect(now.units).toBeCloseTo(60 * ratio, 9);
    expect(now.averageOwn).toBeCloseTo(80 / ratio, 9);
    expect(now.costHome).toBeCloseTo(was.costHome, 9);
    expect(now.salesProfit).toBeCloseTo(was.salesProfit, 9);
  });

  it('leaves the trades as the broker gave them, so a file loaded again still matches', () => {
    expect(after.trades).toEqual(before.trades);
  });

  it('gives the right value and gain, whether the range starts before the split or after it', () => {
    for (const range of ['1D', '5D', '1M', 'ALL'] as const) {
      const { total, gain } = summarise(after, market, range, '2026-03-06');
      expect(total, range).toBeCloseTo(12_000, 6);
      // 30 sold at $90 and 60 held at $100, from 90 that cost and were worth $80 each. The last close before the 5 days was $90.
      expect(gain.amount, range).toBeCloseTo({ '1D': 0, '5D': 2 * 60 * 10, '1M': 2 * (60 * 100 + 30 * 90 - 90 * 80), ALL: 2 * (60 * 20 + 30 * 10) }[range], 6);
    }
  });

  it('draws a graph with no jump on the day', () => {
    const { points } = dailyHistory(after, market, '2026-03-03', '2026-03-06');
    expect(points.map(({ stocks }) => Math.round(stocks))).toEqual([12_000, 12_000, 12_000]);
    const now = currentPoint(after, market, Date.parse('2026-03-06T12:00:00Z'));
    expect(splitProfit(after, now)).toMatchObject({ sold: expect.closeTo(600, 6) as number, held: expect.closeTo(2_400, 6) as number });
  });

  it('counts later trades in the new units, and can sell everything', () => {
    const sold = must(saveTrade(after, demo, trade('c', 'sell', 60 * ratio, 100 / ratio, SPLIT_DAY)));
    expect(positionOf(sold, demo.id).units).toBe(0);
    expect(listSold(sold)[0]?.profit).toBeCloseTo(3_000, 6);
  });

  it('corrects old prices once, whether or not the provider already has', () => {
    const raw = closes(['2026-03-02', 98], ['2026-03-03', 100], [SPLIT_DAY, 101 / ratio]);
    const fixed = restateCloses(raw, [split(newUnits, oldUnits)], null);
    expect(fixed.map(({ close }) => close * ratio)).toEqual([98, 100, 101].map((price) => expect.closeTo(price, 9) as number));
    expect(restateCloses(fixed, [split(newUnits, oldUnits)], null)).toBe(fixed);
    // With nothing from after the split yet, the price now settles it.
    const early = raw.slice(0, 2);
    expect(restateCloses(early, [split(newUnits, oldUnits)], 99 / ratio)[1]?.close).toBeCloseTo(100 / ratio, 9);
    expect(restateCloses(early, [split(newUnits, oldUnits)], 99)).toBe(early);
  });

  it('corrects a last price from before the split, and a previous close on the first day after', () => {
    const own = [split(newUnits, oldUnits)];
    expect(restateQuote(quote(100, '2026-03-03', { previousClose: 98 }), own)).toMatchObject({ price: expect.closeTo(100 / ratio, 9) as number, previousClose: expect.closeTo(98 / ratio, 9) as number });
    for (const previousClose of [100, 100 / ratio]) {
      expect(restateQuote(quote(102 / ratio, SPLIT_DAY, { previousClose }), own).previousClose).toBeCloseTo(100 / ratio, 9);
    }
    const later = quote(100 / ratio, '2026-03-20', { previousClose: 100 });
    expect(restateQuote(later, own)).toBe(later);
    const time = exchangeTime(SPLIT_DAY, 8, 0);
    const early = restateQuote(quote(100, '2026-03-03', { extended: { price: 101 / ratio, time, session: 'pre-market' } }), own);
    expect(early.extended?.price).toBeCloseTo(101 / ratio, 9);
  });
});

it('corrects prices during the day, which providers leave as they were, with their volumes', () => {
  const at = (date: string, price: number) => ({ time: exchangeTime(date, 15, 0), price, volume: 5 });
  expect(restatePoints([at('2026-03-03', 100), at(SPLIT_DAY, 10)], [split(10, 1)], null)).toMatchObject([{ price: 10, volume: 50 }, { price: 10, volume: 5 }]);
});

it('adds up two splits, in either kind of history', () => {
  const both = [split(2, 1, '2026-02-04'), split(10, 1)];
  const portfolio = both.reduce((data, item) => must(saveSplit(data, item)), portfolioOf(trade('a', 'buy', 10, 200, '2026-02-02'), trade('b', 'buy', 10, 100, '2026-02-10')));
  expect(positionOf(portfolio, demo.id)).toMatchObject({ units: 300, averageOwn: 10 });
  const raw = closes(['2026-02-02', 200], ['2026-02-10', 100], [SPLIT_DAY, 10]);
  const fixed = restateCloses(raw, both, null);
  expect(fixed.map(({ close }) => close)).toEqual([10, 10, 10]);
  expect(closeOn({ currency: 'USD', closes: [...fixed] }, '2026-02-20')).toBe(10);
});

describe('what is refused', () => {
  const held = portfolioOf(trade('a', 'buy', 100, 10, '2026-02-02'));
  it('is the same split again, even with its date a few days out', () => {
    const once = must(saveSplit(held, split(10, 1)));
    for (const date of [SPLIT_DAY, '2026-03-06']) expect(saveSplit(once, split(10, 1, date))).toMatchObject({ ok: false, problem: expect.stringContaining(SPLIT_DAY) as string });
    expect(saveSplit(once, split(10, 1, '2026-06-01')).ok).toBe(true);
  });
  it('is a change that leaves a sale larger than the holding, told in the units of that day', () => {
    const sold = must(saveTrade(must(saveSplit(held, split(10, 1))), demo, trade('b', 'sell', 900, 1, '2026-03-10')));
    expect(deleteSplit(sold, split(10, 1).id)).toEqual({ ok: false, problem: 'That would sell 900 units on 2026-03-10, when only 100 were held.' });
    expect(saveTrade(sold, demo, trade('c', 'sell', 60, 10, '2026-02-20'))).toMatchObject({ ok: false });
    expect(saveTrade(sold, demo, trade('c', 'sell', 10, 10, '2026-02-20'))).toMatchObject({ ok: true });
    expect(saveTrade(sold, demo, trade('c', 'sell', 101, 10, '2026-02-20'))).toMatchObject({ problem: 'That would sell 101 units on 2026-02-20, when only 100 were held.' });
  });
  it('is a form that makes no sense', () => {
    expect(readSplitEntry({ newUnits: '1', oldUnits: '10', date: SPLIT_DAY }, SPLIT_DAY)).toEqual({ ok: true, values: { newUnits: 1, oldUnits: 10, date: SPLIT_DAY } });
    for (const wrong of [{ newUnits: '0' }, { oldUnits: '' }, { newUnits: '10' }, { date: '' }, { date: '2026-03-05' }]) {
      expect(readSplitEntry({ newUnits: '1', oldUnits: '10', date: SPLIT_DAY, ...wrong }, SPLIT_DAY).ok).toBe(false);
    }
  });
});

describe('a split nobody has entered', () => {
  const history = (price: number) => ({ currency: 'USD' as const, closes: closes(['2026-02-02', price], ['2026-02-10', price], ['2026-03-10', price]) });
  it.each([[10, 1], [1, 10], [2, 1], [1, 100]])('is spotted from old trades and restated closes: %i for %i', (newUnits, oldUnits) => {
    const now = (100 * oldUnits) / newUnits;
    const trades = [trade('a', 'buy', 5, 97, '2026-02-02'), trade('b', 'buy', 5, 104, '2026-02-10'), trade('c', 'buy', 5, now, '2026-03-10')];
    expect(suggestSplit(trades, history(now))).toEqual({ newUnits, oldUnits, after: '2026-02-10' });
  });
  it.each<[string, Trade[]]>([
    ['prices agree', [trade('a', 'buy', 5, 100, '2026-02-02')]],
    ['the day was only a wild one', [trade('a', 'buy', 5, 135, '2026-02-02')]],
    ['one price among good ones is odd', [trade('a', 'buy', 5, 100, '2026-02-02'), trade('b', 'buy', 5, 1_000, '2026-02-10')]],
    ['a price was typed in cents', [trade('a', 'buy', 5, 10_000, '2026-02-02')]],
    ['everything from then has been sold', [trade('a', 'buy', 5, 1_000, '2026-02-02'), trade('b', 'sell', 5, 1_000, '2026-02-10')]],
    ['it is only an average typed as already held', [trade('a', 'opening', 5, 1_000, '2026-02-02')]],
  ])('is not suggested when %s', (_name, trades) => {
    expect(suggestSplit(trades, history(100))).toBeNull();
  });
});
