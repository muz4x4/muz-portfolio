import { expect, it } from 'vitest';
import { dividendsByStock, dividendsOf, summaryWithIncome } from './dividends';
import { createInstrument } from './instrument';
import { EMPTY_PORTFOLIO } from './portfolio';
import { currentPoint, splitProfit } from './portfolioHistory';
import { summarise, type MarketView } from './portfolioSummary';
import { listSold } from './soldStocks';
import type { Movement, Portfolio, Trade } from './types';

const one = createInstrument('stock', 'DEMO1', 'Demo Company One', 'AUD');
const two = createInstrument('stock', 'DEMO2', 'Demo Company Two', 'AUD');
const trade = (id: string, changes: Partial<Trade>): Trade => ({
  id, instrumentId: one.id, side: 'buy', units: 10, priceEach: 10, totalHome: 100, date: '2026-01-05', reference: null, source: 'file', enteredAt: 1, ...changes,
});
const movement = (id: string, amount: number, date: string, note: string | null, kind: Movement['kind'] = 'dividend'): Movement => ({ id, kind, amount, date, note, reference: null, source: 'file', enteredAt: 1 });

const portfolio: Portfolio = {
  ...EMPTY_PORTFOLIO,
  instruments: { [one.id]: one, [two.id]: two },
  brokerNames: { 'Demo Company One': one.id, 'Demo Company Two': two.id, 'Demo Company': two.id },
  trades: [trade('a', {}), trade('b', { side: 'sell', units: 4, totalHome: 50, date: '2026-01-07' }), trade('c', { instrumentId: two.id }), trade('d', { instrumentId: two.id, side: 'sell', totalHome: 90, date: '2026-01-07' })],
  movements: [
    movement('m1', 15, '2026-01-06', 'Demo Company One DIVIDEND 10@1.5'), movement('m2', 2, '2026-01-20', 'Demo Company One DIVIDEND 6@0.3'),
    movement('m3', 4, '2026-01-06', 'Demo Company Two DIVIDEND 10@0.4'), movement('m4', 7, '2026-01-06', 'Someone Else DIVIDEND 1@7'), movement('m5', 3, '2026-01-06', 'typed by hand'),
    movement('m6', -6, '2026-01-06', 'Demo Company One DIVIDEND fee', 'other'), movement('m7', 500, '2026-01-04', null, 'money-in'),
  ],
};
const market: MarketView = {
  quoteOf: () => ({ price: 12, previousClose: 11, time: Date.parse(`${today}T00:00:00Z`), delivery: 'live', extended: null }), rateOf: () => 1, rateOn: () => 1, historyOf: () => null,
};
const today = '2026-01-20';

it('gives a dividend to the stock its broker’s line names, and guesses at no other', () => {
  expect([...dividendsByStock(portfolio)]).toEqual([[one.id, 17], [two.id, 4]]);
  expect([...dividendsByStock(portfolio, '2026-01-19')]).toEqual([[one.id, 2]]);
  expect(dividendsByStock({ brokerNames: {}, movements: [movement('x', 1, today, 'constructor DIVIDEND 1@1')] }).size).toBe(0);
});

it('lists each dividend of one stock, oldest first, adding up to its total', () => {
  const shuffled = { ...portfolio, movements: [...portfolio.movements].reverse() };
  expect(dividendsOf(shuffled, one.id).map(({ id }) => id)).toEqual(['m1', 'm2']);
  for (const id of [one.id, two.id]) expect(dividendsOf(portfolio, id).reduce((total, { amount }) => total + amount, 0)).toBe(dividendsByStock(portfolio).get(id));
  expect(dividendsOf(portfolio, 'stock:DEMO9')).toEqual([]);
});

it('adds up: each share, those no longer held, and what belongs to no stock make the total profit', () => {
  const all = summaryWithIncome(summarise(portfolio, market, 'ALL', today), portfolio, 'ALL', today);
  const split = splitProfit(portfolio, currentPoint(portfolio, market, Date.parse(`${today}T00:00:00Z`)));
  // Held 6 × 12 − 60, sold 50 − 40, and 17 in dividends.
  expect(all.holdings[0]?.gain?.amount).toBe(12 + 10 + 17);
  expect(listSold(portfolio)).toMatchObject([{ salesProfit: -10, dividends: 4, profit: -6, cost: 100, proceeds: 90, profitPercent: -6 }]);
  const noStock = 7 + 3 - 6;
  expect(39 - 6 + noStock).toBe(split.total);
  expect(all.gain.amount).toBe(split.total);
});

it('knows a dividend by the other word a broker uses for it, and keeps similar names apart', () => {
  const brokerNames = { 'Demo Company One': one.id, 'Demo Company One (DEMO2)': two.id, 'Demo Dividend Fund': 'stock:DEMO3' };
  const movements = [
    movement('a', 30, today, 'Demo Company One (DEMO2) DISTRIBUTION 100@0.3'), movement('b', 5, today, 'Demo Company One DIVIDEND 10@0.5'),
    movement('c', 9, today, 'Demo Dividend Fund DISTRIBUTION 10@0.9'),
  ];
  expect([...dividendsByStock({ brokerNames, movements })]).toEqual([[two.id, 30], [one.id, 5], ['stock:DEMO3', 9]]);
});

it('counts a dividend only in a range that holds its day', () => {
  const day = summaryWithIncome(summarise(portfolio, market, '1D', today), portfolio, '1D', today);
  expect(day.holdings[0]?.gain?.amount).toBe(6 + 2);
  expect(day.gain.amount).toBe(6 + 2);
});
