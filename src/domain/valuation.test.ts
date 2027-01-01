import { describe, expect, it } from 'vitest';
import type { DailySeries, Quote, Trade } from './types';
import { gainPercent, heldGain, sumGains, valueHolding, type Gain, type HoldingInputs } from './valuation';

const quote: Quote = { price: 100, time: 0, previousClose: 95, delivery: 'live', extended: { price: 500, time: 1, session: 'after-hours' } };
const usdToAud = 1.5;

function trade(side: Trade['side'], units: number, totalHome: number, date: string, enteredAt = 0): Trade {
  return { id: `${side}${date}`, instrumentId: 'stock:DEMO1', side, units, totalHome, date, priceEach: null, reference: null, source: 'typed', enteredAt };
}
const closes = (...pairs: [string, number][]): DailySeries => ({ currency: 'USD', closes: pairs.map(([date, close]) => ({ date, close })) });

const today = '2026-03-27';
const base: HoldingInputs = {
  trades: [trade('buy', 10, 1_000, '2025-01-10')],
  quote,
  rate: usdToAud,
  history: closes(['2025-01-10', 60], ['2025-12-31', 80], ['2026-02-27', 90]),
  rateOn: () => usdToAud,
  isSinceClose: ({ date }) => date === today,
};


describe('valueHolding', () => {
  it('values units at the regular price in the home currency, never the after-hours price', () => {
    expect(valueHolding(base, '1D', today).value).toBe(1_500);
  });

  it('counts what was bought or sold that day from its own price, and the rest from the previous close', () => {
    const day = (...trades: Trade[]) => valueHolding({ ...base, trades }, '1D', today).gain;
    const held = trade('buy', 10, 1_000, '2025-01-10');
    // 10 units × US$100 × 1.5 = $1,500 now, after paying $1,600 for them.
    expect(day(trade('buy', 10, 1_600, today))).toMatchObject({ amount: -100, base: 1_600 });
    // The 10 units held rose $75, and the 10 bought fell $100.
    expect(day(held, trade('buy', 10, 1_600, today))?.amount).toBe(-25);
    // Sold for $1,300 what was worth $1,425 at the previous close.
    expect(day(held, trade('sell', 10, 1_300, today))).toMatchObject({ amount: -125, base: 1_425 });
    expect(day(held, trade('sell', 4, 520, today))?.amount).toBe(6 * 7.5 + 520 - 4 * 142.5);
    // Bought and sold on one day needs no previous close.
    const both = [trade('buy', 10, 1_000, today), trade('sell', 10, 1_200, today, 1)];
    expect(valueHolding({ ...base, trades: both, quote: { ...quote, previousClose: null } }, '1D', today).gain).toMatchObject({ amount: 200, base: 1_000 });
    // A position entered today was held before, so it has no price of its own.
    expect(day(trade('opening', 10, 1_000, today))?.amount).toBe(75);
  });

  it('says a sale that day is missing when there is no price, and leaves older ones at nothing', () => {
    const sold = (date: string) => valueHolding({ ...base, quote: undefined, trades: [...base.trades, trade('sell', 10, 1_300, date)] }, '1D', today).gain;
    expect(sold(today)).toBeNull();
    expect(sold('2026-01-10')).toMatchObject({ amount: 0, base: 0 });
  });

  it('takes the day gain from the previous close at the current exchange rate', () => {
    expect(valueHolding(base, '1D', today).gain).toMatchObject({ amount: 75, base: 1_425, since: null });
  });

  it('measures ALL against what was paid, so it includes currency movement', () => {
    const dearerAud = { ...base, rate: 1.2 };
    expect(valueHolding(dearerAud, 'ALL', today).gain).toMatchObject({ amount: 200, base: 1_000, since: null });
  });

  it('measures a range from the close at its start', () => {
    expect(valueHolding(base, '1M', today).gain).toMatchObject({ amount: 150, base: 1_350, since: null });
  });

  it('uses the exchange rate of the day at the start of a range', () => {
    const gain = valueHolding({ ...base, rateOn: () => 1.4 }, '1M', today).gain;
    expect(gain?.amount).toBeCloseTo(1_500 - 1_260);
  });

  it('does not count a purchase as a gain', () => {
    const bought = { ...base, trades: [...base.trades, trade('buy', 10, 1_400, '2026-03-10')] };
    expect(valueHolding(bought, '1M', today).gain).toMatchObject({ amount: 3_000 - 1_350 - 1_400, base: 2_750, since: null });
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
    expect(valueHolding(opened, '1Y', today).gain).toMatchObject({ amount: 150, base: 1_350, since: '2026-02-28' });
    expect(valueHolding(opened, 'ALL', today).gain?.amount).toBe(1_000);
  });

  it('counts what was sold as well as what is held in ALL', () => {
    // Half was sold for 200 less than it cost, and the other half is worth 250 more than it cost.
    const sold = { ...base, trades: [...base.trades, trade('sell', 5, 300, '2026-03-10')] };
    expect(valueHolding(sold, 'ALL', today).gain).toMatchObject({ amount: 750 + 300 - 1_000, base: 1_000 });
  });

  it('gives the profit on what is still held without the sales, which with them makes ALL', () => {
    const sold = { ...base, trades: [...base.trades, trade('sell', 4, 700, '2026-01-10')] };
    for (const range of ['1D', 'ALL'] as const) {
      const holding = valueHolding(sold, range, today);
      const held = heldGain(holding);
      expect(held).toMatchObject({ amount: 300, base: 600, since: null });
      expect(held && gainPercent(held)).toBe(50);
    }
    const all = valueHolding(sold, 'ALL', today);
    expect(300 + all.position.salesProfit).toBe(all.gain?.amount);
    expect(heldGain(valueHolding({ ...sold, rate: null }, 'ALL', today))).toBeNull();
  });

  it('gives ALL the same answer as a range that every trade falls in', () => {
    const traded = { ...base, trades: [...base.trades, trade('sell', 5, 300, '2025-06-10'), trade('buy', 5, 400, '2025-07-10')] };
    expect(valueHolding(traded, 'ALL', today).gain).toEqual(valueHolding(traded, '5Y', today).gain);
  });

  it('still counts a stock sold completely in ALL', () => {
    const gone = { ...base, quote: undefined, trades: [...base.trades, trade('sell', 10, 600, '2025-06-10')] };
    expect(valueHolding(gone, 'ALL', today).gain).toMatchObject({ amount: -400, base: 1_000 });
  });

  it('counts money used again after a sale only once in the percentage', () => {
    const reused = { ...base, trades: [...base.trades, trade('sell', 10, 800, '2025-06-10'), trade('buy', 10, 900, '2025-07-10')] };
    // 1,000 went in, 800 came out, then 900 went back in: never more than 1,100 at once, not 1,900.
    expect(valueHolding(reused, 'ALL', today).gain).toMatchObject({ amount: 1_500 + 800 - 1_900, base: 1_100 });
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
  const plain = (amount: number, start: number, since: string | null = null): Gain => ({ amount, base: start, start, flows: [], since });
  const gainOf = (...trades: Trade[]): Gain | null => valueHolding({ ...base, trades }, 'ALL', today).gain;

  it('adds amounts and works the percentage out from the total', () => {
    expect(sumGains([plain(10, 100), plain(-30, 100)])).toMatchObject({ amount: -20, base: 200, since: null, missing: 0 });
  });
  it('counts what it had to leave out and keeps the latest start date', () => {
    expect(sumGains([plain(1, 1, '2026-01-01'), null, plain(1, 1, '2026-02-01')])).toMatchObject({ amount: 2, missing: 1, since: '2026-02-01' });
  });
  it('counts money moved from one stock to another only once', () => {
    const first = gainOf(trade('buy', 10, 1_000, '2025-01-10'), trade('sell', 10, 900, '2025-06-10', 1));
    const second = gainOf(trade('buy', 10, 900, '2025-06-10', 2));
    expect(sumGains([first, second])).toMatchObject({ amount: -100 + 600, base: 1_000 });
  });
  it('counts both stocks when the second was bought before the first was sold', () => {
    const first = gainOf(trade('buy', 10, 1_000, '2025-01-10'), trade('sell', 10, 900, '2025-06-10', 2));
    const second = gainOf(trade('buy', 10, 900, '2025-06-10', 1));
    expect(sumGains([second, first])).toMatchObject({ base: 1_900 });
  });
  it('never lets a sale pay for a position that was already held', () => {
    const first = gainOf(trade('buy', 10, 1_000, '2025-01-10'), trade('sell', 10, 1_000, '2025-06-10'));
    const held = gainOf(trade('opening', 10, 500, '2025-07-10'));
    expect(sumGains([first, held])).toMatchObject({ base: 1_500 });
  });
});
