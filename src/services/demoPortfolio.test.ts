import { afterEach, describe, expect, it, vi } from 'vitest';
import { addDays, assetHistory, cashNow, cashRecord, summarise, summariseMoney } from '../domain';
import { demoProviders } from '../providers';
import { createDemoPortfolio } from './demoPortfolio';

afterEach(() => vi.useRealTimers());

// The demo's prices move with the date, so try it at different times of year.
describe.each(['2026-01-31', '2026-04-15', '2026-07-01', '2027-11-08'])('the demo on %s', (date) => {
  async function open() {
    vi.useFakeTimers({ now: new Date(`${date}T12:00:00Z`) });
    return createDemoPortfolio(demoProviders(), Date.now());
  }

  it('never spends cash it doesn’t have, and ends with the cash it shows', async () => {
    const portfolio = await open();
    expect(cashNow(portfolio)).toEqual({ balance: 2_500, source: 'records', enteredAt: null });
    expect(cashRecord(portfolio).shortOn).toBeNull();
    expect(portfolio.movements.every(({ kind, amount }) => (kind === 'money-out' ? amount < 0 : amount > 0))).toBe(true);
  });

  // Large sums could put off someone with a small portfolio (Muz, 29 December 2026).
  it('stays under $50,000, now and in the past', async () => {
    const portfolio = await open();
    const market = demoProviders();
    const rate = (await market.rates[0]?.latest('USD', 'AUD'))?.rate ?? NaN;
    const worthOn = new Map<string, number>();
    for (const instrument of Object.values(portfolio.instruments).filter(({ kind }) => kind === 'stock')) {
      const trades = portfolio.trades.filter(({ instrumentId }) => instrumentId === instrument.id);
      for (const { date: day, close } of (await market.history?.daily(instrument, addDays(date, -310)))?.closes ?? []) {
        const units = trades.reduce((sum, trade) => sum + (trade.date > day ? 0 : trade.side === 'buy' ? trade.units : -trade.units), 0);
        worthOn.set(day, (worthOn.get(day) ?? 0) + units * close * rate);
      }
    }
    // Cash is highest just after money comes in.
    const totals = [...worthOn].map(([day, stocks]) => stocks + cashRecord({ ...portfolio, movements: portfolio.movements.filter((movement) => movement.date <= day), trades: portfolio.trades.filter((trade) => trade.date <= day) }).balance);
    expect(Math.max(...totals)).toBeLessThan(50_000);
    const assets = new Map(assetHistory(portfolio, null, date).map(({ time, value }) => [new Date(time).toISOString().slice(0, 10), value]));
    expect(Math.max(...[...worthOn.keys()].map((day, index) => (totals[index] ?? NaN) + (assets.get(day) ?? 0)))).toBeLessThan(50_000);
    expect(totals.at(-1)).toBeGreaterThan(30_000);
  });

  it('balances', async () => {
    const portfolio = await open();
    const noPrices = { quoteOf: () => undefined, rateOf: () => null, rateOn: () => null, historyOf: () => null };
    const summary = summariseMoney(portfolio, summarise(portfolio, noPrices, 'ALL', date).holdings);
    expect((summary.cash ?? NaN) + summary.stocks).toBeCloseTo(summary.expected, 6);
  });
});
