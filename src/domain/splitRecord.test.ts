import { describe, expect, it } from 'vitest';
import { cashByDay } from './cashRecord';
import { createInstrument } from './instrument';
import { EMPTY_PORTFOLIO, saveSplit, saveTrade, type EditResult } from './portfolio';
import { dailyHistory, hasSales } from './portfolioHistory';
import { positionOf, summarise, tradesOf, type MarketView } from './portfolioSummary';
import { splitId } from './splits';
import { isLeftOver, recordOf } from './splitRecord';
import { suggestFromRecord } from './splitSuggestion';
import type { Portfolio, StockSplit, Trade } from './types';

const demo = createInstrument('stock', 'DEMO1', 'Demo Company 1', 'USD');
const DAY = '2026-03-04';
const split = (newUnits: number, oldUnits: number, date = DAY): StockSplit => ({ id: splitId(demo.id, date), instrumentId: demo.id, date, newUnits, oldUnits, enteredAt: 1 });
/** One US dollar is A$2. */
const trade = (id: string, side: Trade['side'], units: number, priceEach: number, date: string, enteredAt = 1): Trade =>
  ({ id, instrumentId: demo.id, side, units, priceEach, totalHome: units * priceEach * 2, date, reference: id, source: 'file', enteredAt });
const must = (result: EditResult): Portfolio => {
  if (!result.ok) throw new Error(result.problem);
  return result.portfolio;
};
const portfolioOf = (...trades: Trade[]): Portfolio => ({ ...EMPTY_PORTFOLIO, instruments: { [demo.id]: demo }, trades });
const suggested = ({ trades, splits }: Portfolio) => {
  const found = suggestFromRecord(trades, splits);
  return found && [found.newUnits, found.oldUnits];
};

/** 120 bought at $80 on average and 30 sold at $90, before the split. The price is $100 when it happens. */
const before = [trade('a', 'buy', 60, 70, '2026-02-02'), trade('b', 'buy', 60, 90, '2026-02-03'), trade('c', 'sell', 30, 90, '2026-02-10')];
const plain = portfolioOf(...before);

describe.each([['a 10-for-1 split', 10, 1], ['a 1-for-10 reverse split', 1, 10], ['a 3-for-2 split', 3, 2]])('%s that the broker records as a sale and a new buy', (_name, newUnits, oldUnits) => {
  const ratio = newUnits / oldUnits;
  const added = split(newUnits, oldUnits);

  describe.each([['at the price paid', 80], ['at the market price', 100]])('%s', (_how, price) => {
    const [out, back] = [trade('out', 'sell', 90, price, DAY, 2), trade('in', 'buy', 90 * ratio, price / ratio, DAY, 3)];
    const pair = [out, back];
    const loaded = portfolioOf(...before, ...pair);
    const settled = must(saveSplit(loaded, added));

    it('is noticed, and stops being asked about once the split is added', () => {
      expect(suggested(loaded)).toEqual([newUnits, oldUnits]);
      expect(suggested(settled)).toBeNull();
      expect(suggested(plain)).toBeNull();
    });

    it('counts once, just as if there had been no such pair', () => {
      const [now, expected] = [positionOf(settled, demo.id), positionOf(must(saveSplit(plain, added)), demo.id)];
      expect(now.units).toBeCloseTo(90 * ratio, 9);
      expect(now.averageOwn).toBeCloseTo(80 / ratio, 9);
      expect([now.costHome, now.salesProfit]).toEqual([expected.costHome, expected.salesProfit]);
    });

    it('comes out the same whether the split or the file came first, and whichever row is first', () => {
      for (const rows of [pair, [...pair].reverse(), pair.map((row) => ({ ...row, enteredAt: 5 - row.enteredAt }))]) {
        const splitFirst = rows.reduce((data, row) => ({ ...data, trades: [...data.trades, row] }), must(saveSplit(plain, added)));
        expect(positionOf(splitFirst, demo.id).units).toBeCloseTo(90 * ratio, 9);
        expect(positionOf(splitFirst, demo.id).costHome).toBe(positionOf(settled, demo.id).costHome);
      }
    });

    it('is still found when its days are a little apart, or away from the date typed', () => {
      const late = portfolioOf(...before, { ...out, date: '2026-03-05' }, { ...back, date: '2026-03-06' });
      expect(suggested(late)).toEqual([newUnits, oldUnits]);
      expect(positionOf(must(saveSplit(late, added)), demo.id).units).toBeCloseTo(90 * ratio, 9);
    });

    it('leaves the cash and the total profit as they were', () => {
      expect(cashByDay(settled)).toEqual(cashByDay(loaded));
      const profit = (data: Portfolio) => positionOf(data, demo.id).units * (100 / ratio) * 2 - positionOf(data, demo.id).costHome + positionOf(data, demo.id).salesProfit;
      expect(profit(settled)).toBeCloseTo(profit(loaded), 6);
    });

    it('draws no jump, and counts later trades as real', () => {
      const market: MarketView = {
        quoteOf: () => undefined, rateOf: () => 2, rateOn: () => 2,
        historyOf: () => ({ currency: 'USD', closes: ['2026-03-02', '2026-03-03', DAY, '2026-03-05'].map((date) => ({ date, close: 100 / ratio })) }),
      };
      expect(dailyHistory(settled, market, '2026-03-02', '2026-03-06').points.map(({ stocks }) => Math.round(stocks))).toEqual([18_000, 18_000, 18_000, 18_000]);
      const sold = must(saveTrade(settled, demo, trade('d', 'sell', 45 * ratio, 100 / ratio, '2026-03-05')));
      expect(positionOf(sold, demo.id).units).toBeCloseTo(45 * ratio, 9);
      expect(positionOf(sold, demo.id).salesProfit).toBeCloseTo(30 * 10 * 2 + 45 * 20 * 2, 6);
    });
  });
});

it('pays for part of a unit, so units match the broker and the money adds up to the cent', () => {
  // 100 at $10 becomes 33 at $30, with a third of a unit paid out.
  const loaded = portfolioOf(trade('a', 'buy', 100, 9, '2026-02-02'), trade('out', 'sell', 100, 10, DAY), trade('in', 'buy', 33, 30, DAY));
  expect(suggested(loaded)).toEqual([1, 3]);
  const now = positionOf(must(saveSplit(loaded, split(1, 3))), demo.id);
  expect(now.units).toBeCloseTo(33, 9);
  expect(now.averageOwn).toBeCloseTo(27, 9);
  // $20 came in, for what had cost a third of $27, twice over in A$.
  expect(now.salesProfit).toBeCloseTo(20 - 18, 6);
  expect(now.costHome - now.salesProfit).toBeCloseTo(1800 - 20, 6);
});

it('puts a small gap in the money, such as a fee, into the profit on sales', () => {
  const loaded = portfolioOf(trade('a', 'buy', 10, 100, '2026-02-02'), trade('out', 'sell', 10, 100, DAY), { ...trade('in', 'buy', 100, 10, DAY), totalHome: 2005 });
  const settled = must(saveSplit(loaded, split(10, 1)));
  expect(positionOf(settled, demo.id)).toMatchObject({ units: 100, costHome: 2000, salesProfit: -5 });
  expect(tradesOf(settled, demo.id).filter(isLeftOver)).toHaveLength(1);
  expect(hasSales(settled)).toBe(false);
  expect(summarise(settled, { quoteOf: () => undefined, rateOf: () => 2, rateOn: () => 2, historyOf: () => null }, 'ALL', '2026-03-06').holdings).toHaveLength(1);
});

it('takes several rows a side as one record, as when each buy was a position of its own', () => {
  const loaded = portfolioOf(
    trade('a', 'buy', 5, 70, '2026-02-02'), trade('b', 'buy', 5, 90, '2026-02-03'),
    trade('out1', 'sell', 5, 70, DAY), trade('out2', 'sell', 5, 90, DAY), trade('in1', 'buy', 50, 7, DAY), trade('in2', 'buy', 50, 9, DAY),
  );
  expect(suggested(loaded)).toEqual([10, 1]);
  const added = split(10, 1);
  const settled = must(saveSplit(loaded, added));
  expect(recordOf(added, settled.trades, settled.splits)?.buys).toHaveLength(2);
  expect(positionOf(settled, demo.id)).toMatchObject({ units: 100, averageOwn: 8, salesProfit: 0 });
});

it('keeps two splits with a record each apart', () => {
  const loaded = portfolioOf(
    trade('a', 'buy', 10, 200, '2025-02-03'), trade('out1', 'sell', 10, 200, '2025-06-02'), trade('in1', 'buy', 20, 100, '2025-06-02'),
    trade('out2', 'sell', 20, 100, DAY), trade('in2', 'buy', 200, 10, DAY),
  );
  expect(suggested(loaded)).toEqual([10, 1]);
  const once = must(saveSplit(loaded, split(10, 1)));
  expect(suggested(once)).toEqual([2, 1]);
  expect(positionOf(must(saveSplit(once, split(2, 1, '2025-06-02'))), demo.id)).toMatchObject({ units: 200, averageOwn: 10, costHome: 4000, salesProfit: 0 });
});

it('keeps a buy in the new units apart, when it came before the broker’s record', () => {
  const loaded = portfolioOf(
    trade('a', 'buy', 10, 100, '2026-02-02'), trade('new', 'buy', 50, 10, '2026-03-05'),
    trade('out', 'sell', 10, 100, '2026-03-06'), trade('in', 'buy', 100, 10, '2026-03-06'),
  );
  const settled = must(saveSplit(loaded, split(10, 1)));
  expect(positionOf(settled, demo.id)).toMatchObject({ units: 150, averageOwn: 10, salesProfit: 0 });
  // With the date typed after that buy, the buy would be in the old units, so nothing matches and more is never sold than held.
  const late = saveSplit(loaded, split(10, 1, '2026-03-06'));
  expect(late.ok && recordOf(split(10, 1, '2026-03-06'), loaded.trades, late.portfolio.splits)).toBeNull();
});

describe('real trades are left alone', () => {
  it.each<[string, Trade[]]>([
    ['only part was sold', [trade('out', 'sell', 50, 100, DAY), trade('in', 'buy', 500, 10, DAY)]],
    ['the same number came back', [trade('out', 'sell', 90, 100, DAY), trade('in', 'buy', 90, 100, DAY)]],
    ['a few more came back after a dip', [trade('out', 'sell', 90, 100, DAY), trade('in', 'buy', 98, 92, '2026-03-06')]],
    ['far less money went back in', [trade('out', 'sell', 90, 100, DAY), trade('in', 'buy', 180, 25, DAY)]],
    ['weeks went by', [trade('out', 'sell', 90, 100, DAY), trade('in', 'buy', 900, 10, '2026-03-20')]],
  ])('when %s', (_name, trades) => {
    const loaded = portfolioOf(...before, ...trades);
    expect(suggested(loaded)).toBeNull();
    expect(recordOf(split(10, 1), loaded.trades, [split(10, 1)])).toBeNull();
  });
});
