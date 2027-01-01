import { expect, it } from 'vitest';
import { createInstrument } from './instrument';
import { EMPTY_PORTFOLIO } from './portfolio';
import { splitProfit } from './portfolioHistory';
import { listSold } from './soldStocks';
import type { Trade } from './types';

const [one, two, three] = ['DEMO1', 'DEMO2', 'DEMO3'].map((symbol) => createInstrument('stock', symbol, symbol, 'USD')) as [ReturnType<typeof createInstrument>, ReturnType<typeof createInstrument>, ReturnType<typeof createInstrument>];
let made = 0;
const trade = (instrumentId: string, side: Trade['side'], units: number, totalHome: number, date: string): Trade =>
  ({ id: `t${(made += 1)}`, instrumentId, side, units, totalHome, date, priceEach: null, reference: null, source: 'typed', enteredAt: made });
const portfolio = (...trades: Trade[]) => ({ ...EMPTY_PORTFOLIO, instruments: { [one.id]: one, [two.id]: two, [three.id]: three }, trades });

it('lists what was sold completely, the latest first, with the profit over every sale', () => {
  const sold = listSold(portfolio(
    trade(one.id, 'buy', 100, 1_000, '2026-01-05'), trade(one.id, 'sell', 40, 600, '2026-01-10'), trade(one.id, 'sell', 60, 500, '2026-01-20'),
    trade(two.id, 'opening', 10, 200, '2026-01-05'), trade(two.id, 'sell', 10, 150, '2026-02-01'),
    trade(three.id, 'buy', 10, 100, '2026-01-05'), trade(three.id, 'sell', 9, 100, '2026-02-02'),
  ));
  expect(sold).toEqual([
    { instrument: two, cost: 200, proceeds: 150, salesProfit: -50, dividends: 0, profit: -50, profitPercent: -25, soldOn: '2026-02-01' },
    { instrument: one, cost: 1_000, proceeds: 1_100, salesProfit: 100, dividends: 0, profit: 100, profitPercent: 10, soldOn: '2026-01-20' },
  ]);
});

it('leaves out one that was bought again, and counts both times once it is sold again', () => {
  const again = [trade(one.id, 'buy', 10, 100, '2026-01-01'), trade(one.id, 'sell', 10, 150, '2026-01-02'), trade(one.id, 'buy', 5, 100, '2026-01-03')];
  expect(listSold(portfolio(...again))).toEqual([]);
  const data = portfolio(...again, trade(one.id, 'sell', 5, 90, '2026-01-04'));
  // The $150 from the first sale paid for the second buy, so no more than $100 was ever in it.
  expect(listSold(data)).toMatchObject([{ cost: 200, proceeds: 240, profit: 40, profitPercent: 40 }]);
  expect(splitProfit(data, { profit: 40, time: 0 }).sold).toBe(40);
});

it('gives no percentage for shares that cost nothing', () => {
  expect(listSold(portfolio(trade(one.id, 'opening', 1, 0, '2026-01-01'), trade(one.id, 'sell', 1, 5, '2026-01-02')))).toMatchObject([{ profit: 5, profitPercent: null }]);
});
