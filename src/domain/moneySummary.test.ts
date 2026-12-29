import { describe, expect, it } from 'vitest';
import { cashRecord } from './cashRecord';
import { createInstrument } from './instrument';
import { byFinancialYear, summariseMoney } from './moneySummary';
import { EMPTY_PORTFOLIO } from './portfolio';
import { summarise, type MarketView } from './portfolioSummary';
import type { Movement, MovementKind, Portfolio, Trade } from './types';

const a = createInstrument('stock', 'DEMO1', '', 'AUD');
const b = createInstrument('stock', 'DEMO2', '', 'AUD');
let nextId = 0;
const trade = (instrumentId: string, side: Trade['side'], units: number, totalHome: number, date = '2026-01-05'): Trade => {
  nextId += 1;
  return { id: `${nextId}`, instrumentId, side, units, totalHome, date, priceEach: null, reference: null, source: 'typed', enteredAt: nextId };
};
const move = (kind: MovementKind, amount: number, date = '2026-01-01'): Movement => {
  nextId += 1;
  return { id: `${nextId}`, kind, amount, date, note: null, reference: null, source: 'typed', enteredAt: nextId };
};

/** The summary, at these prices in the home currency. */
function check(data: { trades?: Trade[]; movements?: Movement[]; cash?: number }, prices: Record<string, number> = {}) {
  const portfolio: Portfolio = {
    ...EMPTY_PORTFOLIO,
    instruments: { [a.id]: a, [b.id]: b },
    trades: data.trades ?? [],
    movements: data.movements ?? [],
    cashEntries: data.cash === undefined ? [] : [{ id: 'c', balance: data.cash, enteredAt: 1, note: null }],
  };
  const market: MarketView = {
    quoteOf: (id) => {
      const price = prices[id];
      return price === undefined ? undefined : { price, previousClose: null, time: 0, delivery: 'live', extended: null };
    },
    rateOf: () => 1,
    rateOn: () => 1,
    historyOf: () => null,
  };
  return summariseMoney(portfolio, summarise(portfolio, market, 'ALL', '2026-02-01').holdings);
}

describe('summariseMoney', () => {
  it('balances to the cent after money in, trades, dividends, fees and money out', () => {
    const summary = check({
      movements: [move('money-in', 10_000), move('dividend', 50.25), move('other', -10.1), move('money-out', -2_000), move('money-out', -500)],
      trades: [trade(a.id, 'buy', 100, 1_000.33), trade(a.id, 'buy', 50, 700.2), trade(a.id, 'sell', 30, 450.45), trade(b.id, 'buy', 10, 3_000)],
      cash: 3_290.07,
    }, { [a.id]: 12, [b.id]: 290 });
    expect(summary).toMatchObject({ moneyIn: 10_000, moneyOut: 2_500, openingCost: 0, dividends: 50.25, other: -10.1, stocks: 4_340, cash: 3_290.07 });
    expect(summary.expected).toBeCloseTo(7_630.07, 6);
    expect(summary.gap).toBeCloseTo(0, 6);
    expect(summary.isBalanced).toBe(true);
  });

  it('counts a position already held as if its cost had been paid in', () => {
    const trades = [trade(a.id, 'opening', 100, 1_000), trade(a.id, 'sell', 40, 600)];
    const summary = check({ trades, cash: 600 }, { [a.id]: 20 });
    expect(summary).toMatchObject({ moneyIn: 0, openingCost: 1_000, heldProfit: 600, salesProfit: 200, expected: 1_800, gap: 0, isBalanced: true });
  });

  it('keeps the profit or loss on a stock that is fully sold', () => {
    const trades = [trade(a.id, 'buy', 10, 1_000), trade(a.id, 'sell', 10, 800)];
    expect(check({ movements: [move('money-in', 1_000)], trades, cash: 800 }))
      .toMatchObject({ heldProfit: 0, salesProfit: -200, stocks: 0, expected: 800, gap: 0 });
  });

  it('counts a stock with no price at its cost, and says so', () => {
    const trades = [trade(a.id, 'buy', 10, 100), trade(b.id, 'buy', 10, 200)];
    expect(check({ movements: [move('money-in', 300)], trades, cash: 0 }, { [a.id]: 15 }))
      .toMatchObject({ stocks: 350, heldProfit: 50, countedAtCost: 1, gap: 0, isBalanced: true });
  });

  it('can’t tell until a cash balance is entered', () => {
    expect(check({ movements: [move('money-in', 300)] })).toMatchObject({ cash: null, expected: 300, gap: null, isBalanced: false });
  });

  it('shows a deposit that was never entered as more than the records explain', () => {
    expect(check({ movements: [move('money-in', 1_000)], cash: 6_000 })).toMatchObject({ gap: 5_000, isBalanced: false });
  });

  it('shows a payment out that was never entered as less', () => {
    expect(check({ movements: [move('money-in', 1_000)], cash: 700 })).toMatchObject({ gap: -300, isBalanced: false });
  });

  it('forgives less than one dollar', () => {
    expect(check({ movements: [move('money-in', 1_000)], cash: 1_000.99 }).isBalanced).toBe(true);
    expect(check({ movements: [move('money-in', 1_000)], cash: 999 }).isBalanced).toBe(false);
  });

  it('claims no check when cash comes from the same records', () => {
    const portfolio: Portfolio = { ...EMPTY_PORTFOLIO, movements: [move('money-in', 300)], cashFileOn: '2026-01-02' };
    expect(summariseMoney(portfolio, [])).toMatchObject({ cash: 300, isCashWorkedOut: true, gap: null, isBalanced: false });
  });

  it('agrees with the cash record on what cash should be', () => {
    const movements = [move('money-in', 1_000), move('money-out', -100)];
    const trades = [trade(b.id, 'opening', 5, 500), trade(a.id, 'buy', 10, 300)];
    const summary = check({ movements, trades, cash: 900 }, { [a.id]: 35, [b.id]: 90 });
    expect(summary.gap).toBeCloseTo(900 - cashRecord({ movements, trades }).balance, 6);
  });
});

describe('byFinancialYear', () => {
  it('starts a new year on 1 July, newest first', () => {
    const years = byFinancialYear([move('money-out', -1, '2025-06-30'), move('money-out', -2, '2025-07-01'), move('money-out', -3, '2026-06-30')]);
    expect(years.map(({ name, movements }) => [name, movements.map(({ amount }) => amount)])).toEqual([['2025–26', [-3, -2]], ['2024–25', [-1]]]);
  });

  it('names the year that ends a century', () => {
    expect(byFinancialYear([move('money-in', 1, '1999-08-01')])[0]?.name).toBe('1999–00');
  });
});
