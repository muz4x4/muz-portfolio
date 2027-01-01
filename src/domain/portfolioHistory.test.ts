import { typeCash } from './cashRecord';
import { describe, expect, it } from 'vitest';
import { withIncome } from './dividends';
import { createInstrument } from './instrument';
import { EMPTY_PORTFOLIO } from './portfolio';
import { groupFlows, moneyMoved } from './moneyFlows';
import type { HistoryPoint } from './pastRecord';
import { currentPoint, dailyHistory, gainSince, intradayHistory, splitProfit, upToOldest } from './portfolioHistory';
import { summarise, type MarketView } from './portfolioSummary';
import type { Movement, Portfolio, Quote, Trade } from './types';

const one = createInstrument('stock', 'DEMO1', 'Demo Company 1', 'USD');
const two = createInstrument('stock', 'DEMO2', 'Demo Company 2', 'USD');
const at = (date: string) => Date.parse(`${date}T00:00:00Z`);

const trade = (id: string, changes: Partial<Trade>): Trade => ({
  id, instrumentId: one.id, side: 'buy', units: 10, priceEach: 5, totalHome: 100, date: '2026-01-05', reference: null, source: 'file', enteredAt: 1, ...changes,
});
const movement = (id: string, amount: number, date: string, kind: Movement['kind'] = amount > 0 ? 'money-in' : 'money-out'): Movement => ({
  id, kind, amount, date, note: null, reference: null, source: 'file', enteredAt: 1,
});
const portfolioWith = (changes: Partial<Portfolio>): Portfolio => ({ ...EMPTY_PORTFOLIO, instruments: { [one.id]: one, [two.id]: two }, ...changes });

/** US$1 is A$2 until 7 January, then A$1. */
function market(closes: Record<string, [string, number][]>, quotes: Record<string, Partial<Quote>> = {}): MarketView {
  return {
    quoteOf: (id) => quotes[id] && ({ price: 0, time: 0, previousClose: null, delivery: 'live', extended: null, ...quotes[id] }),
    rateOf: () => 1,
    rateOn: (_, date) => (date < '2026-01-07' ? 2 : 1),
    historyOf: (id) => (closes[id] ? { currency: 'USD', closes: closes[id].map(([date, close]) => ({ date, close })) } : null),
  };
}
const DEMO1: [string, number][] = [['2026-01-05', 5], ['2026-01-06', 6], ['2026-01-07', 20], ['2026-01-08', 30]];
const pick = (points: HistoryPoint[], key: keyof HistoryPoint) => points.map((point) => point[key]);

describe('splitProfit', () => {
  it('splits the graph’s profit now into sold and still held, counting stocks no longer held', () => {
    const portfolio = portfolioWith({ trades: [
      trade('a', {}), trade('b', { side: 'sell', units: 4, totalHome: 30, date: '2026-01-06' }),
      trade('c', { instrumentId: two.id, totalHome: 50 }), trade('d', { instrumentId: two.id, side: 'sell', totalHome: 70, date: '2026-01-06' }),
    ] });
    const now = currentPoint(portfolio, market({}, { [one.id]: { price: 15 } }), at('2026-01-08'));
    // Sold: 30 − 40, and 70 − 50. Held: 6 × 15 − 60.
    expect(splitProfit(portfolio, now)).toEqual({ sold: 10, held: 30, dividends: 0, other: 0, total: 40, hasSales: true });
    expect(splitProfit(portfolio, now).total).toBe(gainSince(now, now, true));
  });

  it('adds dividends and other fees, and every part adds up to Home’s gain and the graph’s last point', () => {
    const portfolio = portfolioWith({
      trades: [trade('a', {}), trade('b', { side: 'sell', units: 4, totalHome: 30, date: '2026-01-06' })],
      movements: [movement('in', 500, '2026-01-05'), movement('d', 12, '2026-01-06', 'dividend'), movement('f', -5, '2026-01-07', 'other'), movement('e', 3, '2026-01-08', 'dividend'), movement('out', -50, '2026-01-08')],
    });
    const prices = market({ [one.id]: DEMO1 }, { [one.id]: { price: 15, previousClose: 14, time: at('2026-01-08') } });
    const now = currentPoint(portfolio, prices, at('2026-01-08'));
    const split = splitProfit(portfolio, now);
    // Sold: 30 − 40. Held: 6 × 15 − 60.
    expect(split).toMatchObject({ sold: -10, held: 30, dividends: 15, other: -5, total: 30 });
    const gain = (range: '1D' | 'ALL') => withIncome(summarise(portfolio, prices, range, '2026-01-08').gain, portfolio, range, '2026-01-08').amount;
    expect(gain('ALL')).toBe(split.total);
    // Six units up $1, and that day's dividend.
    expect(gain('1D')).toBe(6 + 3);
    // Each counts from its own day. At cost 10 × A$10: 60 + 30 − 100 less … plus 12, then the fee.
    const { points } = dailyHistory(portfolio, prices, null, '2026-01-08');
    expect(pick(points, 'profit')).toEqual([0, 6 * 12 - 60 - 10 + 12, 6 * 20 - 60 - 10 + 12 - 5]);
  });

  it('has nothing to split before the first sale', () => {
    expect(splitProfit(portfolioWith({ trades: [trade('a', {})] }), { profit: 5, time: 0 })).toMatchObject({ sold: 0, held: 5, hasSales: false });
  });
});

describe('dailyHistory', () => {
  it('values each day at that day’s close and exchange rate, from the first record', () => {
    const portfolio = portfolioWith({ trades: [trade('a', {})], movements: [movement('m', 150, '2026-01-02')] });
    const { points } = dailyHistory(portfolio, market({ [one.id]: DEMO1 }), null, '2026-01-08');
    expect(pick(points, 'time')).toEqual(['2026-01-02', '2026-01-05', '2026-01-06', '2026-01-07'].map(at));
    expect(pick(points, 'stocks')).toEqual([0, 100, 120, 200]);
    expect(pick(points, 'cash')).toEqual([150, 50, 50, 50]);
    expect(pick(points, 'value')).toEqual([150, 150, 170, 250]);
    expect(pick(points, 'profit')).toEqual([0, 0, 20, 100]);
  });

  it('keeps the profit of a sale, and never counts money in or out as profit', () => {
    const portfolio = portfolioWith({
      trades: [trade('a', {}), trade('b', { side: 'sell', units: 5, totalHome: 80, date: '2026-01-06', enteredAt: 2 })],
      movements: [movement('in', 100, '2026-01-05'), movement('out', -80, '2026-01-07')],
    });
    const { points } = dailyHistory(portfolio, market({ [one.id]: DEMO1 }), null, '2026-01-08');
    expect(pick(points, 'profit')).toEqual([0, 40, 80]);
    expect(pick(points, 'cash')).toEqual([0, 80, 0]);
  });

  it('starts at the range’s first day with everything before it counted', () => {
    const portfolio = portfolioWith({ trades: [trade('a', {})], movements: [movement('m', 100, '2026-01-05')] });
    const { points } = dailyHistory(portfolio, market({ [one.id]: DEMO1 }), '2026-01-06', '2026-01-08');
    expect(pick(points, 'stocks')).toEqual([120, 200]);
  });

  it('counts a stock with no price at cost, and says which', () => {
    const portfolio = portfolioWith({ trades: [trade('a', {}), trade('b', { instrumentId: two.id, totalHome: 70 })] });
    const { points, atCost } = dailyHistory(portfolio, market({ [one.id]: DEMO1 }), null, '2026-01-07');
    expect(pick(points, 'stocks')).toEqual([170, 190]);
    expect(pick(points, 'profit')).toEqual([0, 20]);
    expect(atCost).toEqual([two.id]);
  });

  it('is empty with nothing recorded', () => {
    expect(dailyHistory(EMPTY_PORTFOLIO, market({}), null, '2026-01-08').points).toEqual([]);
  });
});

describe('cash in the history', () => {
  const entry = (balance: number, date: string) => ({ id: date, balance, enteredAt: new Date(`${date}T12:00:00`).getTime(), note: null });
  const cashOf = (changes: Partial<Portfolio>) => {
    const { points, cashFrom } = dailyHistory(portfolioWith(changes), market({ [one.id]: DEMO1 }), '2026-01-05', '2026-01-09');
    return { cash: pick(points, 'cash'), cashFrom };
  };

  it('uses typed balances when no money in was recorded, and says from when', () => {
    expect(cashOf({ trades: [trade('a', {})], cashEntries: [entry(30, '2026-01-06'), entry(40, '2026-01-08')] }))
      .toEqual({ cash: [0, 30, 30, 40], cashFrom: '2026-01-06' });
  });
  const records = { movements: [movement('m', 100, '2026-01-05'), movement('n', -10, '2026-01-07')], cashEntries: [entry(0, '2026-01-06'), entry(85, '2026-01-08')] };
  it('shows only the records where a file is loaded, never what was typed', () => {
    expect(cashOf({ ...records, cashFileOn: '2026-01-07' })).toEqual({ cash: [100, 100, 90, 90], cashFrom: null });
  });
  it('trusts records typed by hand up to the last one, then a balance typed since', () => {
    expect(cashOf(records)).toEqual({ cash: [100, 100, 90, 85], cashFrom: null });
  });
  it('puts an override only on the point for now', () => {
    const data = typeCash(portfolioWith({ ...records, cashFileOn: '2026-01-07' }), entry(60, '2026-01-06'));
    expect(currentPoint(data, market({}), at('2026-01-09')).cash).toBe(60);
    expect(pick(dailyHistory(data, market({}), '2026-01-05', '2026-01-09').points, 'cash')).toEqual([100, 100, 90, 90]);
  });
});

describe('currentPoint', () => {
  it('uses live prices and the cash shown on Home', () => {
    const now = at('2026-01-09');
    const portfolio = portfolioWith({ trades: [trade('a', {})], cashEntries: [{ id: 'c', balance: 25, enteredAt: 1, note: null }] });
    expect(currentPoint(portfolio, market({}, { [one.id]: { price: 12 } }), now)).toEqual({ time: now, stocks: 120, cash: 25, value: 145, assets: 0, total: 145, profit: 20 });
  });
  it('uses the last close when there is no live price, rather than dropping to cost', () => {
    const portfolio = portfolioWith({ trades: [trade('a', {})] });
    expect(currentPoint(portfolio, market({ [one.id]: DEMO1 }), at('2026-01-09')).stocks).toBe(300);
  });
});

describe('intradayHistory', () => {
  it('adds up each holding’s latest price at every step, carrying in the last one from before', () => {
    const portfolio = portfolioWith({ trades: [trade('a', {}), trade('b', { instrumentId: two.id })] });
    const start = at('2026-01-08');
    const prices = new Map([
      [one.id, [{ time: start - 900, price: 9 }, { time: start - 300, price: 10 }, { time: start, price: 11 }, { time: start + 600, price: 12 }]],
      [two.id, [{ time: start + 300, price: 21 }, { time: start + 600, price: 22 }]],
    ]);
    const { points } = intradayHistory(portfolio, market({}), prices, start - 300);
    expect(pick(points, 'time')).toEqual([-300, 0, 300, 600].map((after) => start + after));
    expect(pick(points, 'stocks')).toEqual([310, 320, 320, 340]);
  });
});

describe('groupFlows', () => {
  const movements = [movement('a', 100, '2026-01-02'), movement('b', 50, '2026-01-20'), movement('c', -30, '2026-01-20'), movement('d', -40, '2026-03-02'), movement('e', 9, '2026-01-03', 'dividend')];
  it('keeps days apart, and leaves out dividends', () => {
    expect(groupFlows(movements, 'day')).toEqual([
      { date: '2026-01-02', amount: 100, count: 1 }, { date: '2026-01-20', amount: 50, count: 1 },
      { date: '2026-01-20', amount: -30, count: 1 }, { date: '2026-03-02', amount: -40, count: 1 },
    ]);
  });
  it('adds up a month or a year, with money in and money out kept apart', () => {
    expect(groupFlows(movements, 'month')).toEqual([
      { date: '2026-01-20', amount: 150, count: 2 }, { date: '2026-01-20', amount: -30, count: 1 }, { date: '2026-03-02', amount: -40, count: 1 },
    ]);
    expect(groupFlows(movements, 'year')).toEqual([{ date: '2026-01-20', amount: 150, count: 2 }, { date: '2026-03-02', amount: -70, count: 2 }]);
  });
});

describe('gainSince', () => {
  it('shows a loss as a loss, however much money went in', () => {
    const portfolio = portfolioWith({
      trades: [trade('a', { totalHome: 1_000 })],
      movements: [movement('first', 10, '2026-01-02'), movement('in', 2_000, '2026-01-05'), movement('out', -300, '2026-01-07')],
    });
    const prices = market({ [one.id]: DEMO1 }, { [one.id]: { price: 80 } });
    const { points: [first] } = dailyHistory(portfolio, prices, null, '2026-01-08');
    const now = currentPoint(portfolio, prices, new Date(2026, 0, 8, 12).getTime());
    expect(first?.value).toBe(10);
    expect(now.value).toBe(1_510);
    expect(gainSince(first, now, true)).toBe(-200);
    expect(moneyMoved(portfolio.movements, null)).toEqual({ moneyIn: 2_010, moneyOut: 300 });
    expect(moneyMoved(portfolio.movements, '2026-01-05')).toEqual({ moneyIn: 0, moneyOut: 300 });
  });

  it('measures a shorter range from its first point', () => {
    const point = (profit: number): HistoryPoint => ({ time: 0, stocks: 0, cash: 0, value: 0, assets: 0, total: 0, profit });
    expect(gainSince(point(50), point(80), false)).toBe(30);
    expect(gainSince(undefined, point(80), true)).toBeNull();
  });
});

it('draws a part-updated total only as far as the oldest stock goes', () => {
  const at = (...times: number[]) => times.map((time) => ({ time, price: 1 }));
  const prices = new Map([['stock:NEW', at(1, 2, 3, 4)], ['stock:OLD', at(1, 2)], ['crypto:DEMO', at(1)]]);
  const cut = upToOldest(prices, (id) => id !== 'stock:NEW');
  expect([...cut.values()].map((points) => points.length)).toEqual([2, 2, 1]);
  expect(upToOldest(prices, () => false)).toBe(prices);
});
