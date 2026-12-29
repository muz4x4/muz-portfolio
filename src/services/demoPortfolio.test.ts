import { afterEach, describe, expect, it, vi } from 'vitest';
import { cashNow, cashRecord, summarise, summariseMoney } from '../domain';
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
    expect(cashNow(portfolio)).toEqual({ balance: 5_000, source: 'records', enteredAt: null });
    expect(cashRecord(portfolio).shortOn).toBeNull();
    expect(portfolio.movements.every(({ kind, amount }) => (kind === 'money-out' ? amount < 0 : amount > 0))).toBe(true);
  });

  it('balances', async () => {
    const portfolio = await open();
    const noPrices = { quoteOf: () => undefined, rateOf: () => null, rateOn: () => null, historyOf: () => null };
    const summary = summariseMoney(portfolio, summarise(portfolio, noPrices, 'ALL', date).holdings);
    expect((summary.cash ?? NaN) + summary.stocks).toBeCloseTo(summary.expected, 6);
  });
});
