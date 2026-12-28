import { describe, expect, it } from 'vitest';
import type { DailySeries, Quote, Trade } from './types';
import { sumGains, valueHolding, type HoldingInputs } from './valuation';

const quote: Quote = { price: 100, time: 0, previousClose: 95, delivery: 'live', extended: { price: 500, time: 1, session: 'after-hours' } };
const usdToAud = 1.5;

function trade(side: Trade['side'], units: number, totalHome: number, date: string): Trade {
  return { id: `${side}${date}`, instrumentId: 'stock:DEMO1', side, units, totalHome, date, priceEach: null, reference: null, source: 'typed', enteredAt: 0 };
}
const closes = (...pairs: [string, number][]): DailySeries => ({ currency: 'USD', closes: pairs.map(([date, close]) => ({ date, close })) });

const base: HoldingInputs = {
  trades: [trade('buy', 10, 1_000, '2025-01-10')],
  quote,
  rate: usdToAud,
  history: closes(['2025-01-10', 60], ['2025-12-31', 80], ['2026-02-27', 90]),
  rateOn: () => usdToAud,
};
const today = '2026-03-27';

describe('valueHolding', () => {
  it('values units at the regular price in the home currency, never the after-hours price', () => {
    expect(valueHolding(base, '1D', today).value).toBe(1_500);
  });

  it('takes the day gain from the previous close at the current exchange rate', () => {
    expect(valueHolding(base, '1D', today).gain).toEqual({ amount: 75, base: 1_425, since: null });
  });

  it('measures ALL against what was paid, so it includes currency movement', () => {
    const dearerAud = { ...base, rate: 1.2 };
    expect(valueHolding(dearerAud, 'ALL', today).gain).toEqual({ amount: 200, base: 1_000, since: null });
  });

  it('measures a range from the close at its start', () => {
    expect(valueHolding(base, '1M', today).gain).toEqual({ amount: 150, base: 1_350, since: null });
  });

  it('uses the exchange rate of the day at the start of a range', () => {
    const gain = valueHolding({ ...base, rateOn: () => 1.4 }, '1M', today).gain;
    expect(gain?.amount).toBeCloseTo(1_500 - 1_260);
  });

  it('does not count a purchase as a gain', () => {
    const bought = { ...base, trades: [...base.trades, trade('buy', 10, 1_400, '2026-03-10')] };
    expect(valueHolding(bought, '1M', today).gain).toEqual({ amount: 3_000 - 1_350 - 1_400, base: 2_750, since: null });
  });

  it('does not count a sale as a loss', () => {
    const sold = { ...base, trades: [...base.trades, trade('sell', 5, 700, '2026-03-10')] };
    expect(valueHolding(sold, '1M', today).gain?.amount).toBe(750 + 700 - 1_350);
  });

  it('includes a stock sold out during the range, without needing its price now', () => {
    const { quote: _unused, ...rest } = base;
    const sold = { ...rest, quote: undefined, trades: [...base.trades, trade('sell', 10, 1_500, '2026-03-10')] };
    expect(valueHolding(sold, '1M', today)).toMatchObject({ value: 0, gain: { amount: 150 } });
  });

  it('counts an opening position only from the day it was entered', () => {
    const opened = { ...base, trades: [trade('opening', 10, 500, '2026-02-28')] };
    // Worth 90 × 1.5 × 10 that day. What was paid is irrelevant to the past year.
    expect(valueHolding(opened, '1Y', today).gain).toEqual({ amount: 150, base: 1_350, since: '2026-02-28' });
    expect(valueHolding(opened, 'ALL', today).gain?.amount).toBe(1_000);
  });

  it('says nothing rather than zero when a price or rate is missing', () => {
    expect(valueHolding({ ...base, quote: undefined }, '1D', today)).toMatchObject({ value: null, gain: null });
    expect(valueHolding({ ...base, rate: null }, '1D', today)).toMatchObject({ value: null, gain: null });
    expect(valueHolding({ ...base, quote: { ...quote, previousClose: null } }, '1D', today)).toMatchObject({ value: 1_500, gain: null });
    expect(valueHolding({ ...base, history: null }, '1Y', today)).toMatchObject({ value: 1_500, gain: null });
    expect(valueHolding(base, '5Y', today).gain).not.toBeNull(); // Bought within the range: no start price needed.
  });
});

describe('sumGains', () => {
  it('adds amounts and works the percentage out from the total', () => {
    const total = sumGains([{ amount: 10, base: 100, since: null }, { amount: -30, base: 100, since: null }]);
    expect(total).toEqual({ amount: -20, base: 200, since: null, missing: 0 });
  });
  it('counts what it had to leave out and keeps the latest start date', () => {
    const total = sumGains([{ amount: 1, base: 1, since: '2026-01-01' }, null, { amount: 1, base: 1, since: '2026-02-01' }]);
    expect(total).toMatchObject({ amount: 2, missing: 1, since: '2026-02-01' });
  });
});
