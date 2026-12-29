import { describe, expect, it } from 'vitest';
import { brokerCheck } from './brokerCheck';
import { createInstrument } from './instrument';
import { EMPTY_PORTFOLIO } from './portfolio';
import { summarise, type MarketView } from './portfolioSummary';
import type { Instrument, Trade } from './types';

const zebra = createInstrument('stock', 'DEMO1', 'Zebra Demo', 'USD');
const apple = createInstrument('stock', 'DEMO2', 'Anchor Demo', 'USD');
const local = createInstrument('stock', 'DEMO3', 'Local Demo', 'AUD');
let nextId = 0;
const trade = ({ id }: Instrument, side: Trade['side'], units: number, priceEach: number | null, totalHome: number): Trade => {
  nextId += 1;
  return { id: `${nextId}`, instrumentId: id, side, units, priceEach, totalHome, date: '2026-01-05', reference: null, source: 'typed', enteredAt: nextId };
};

/** US$1 is A$1.50 now. */
function check(trades: Trade[], prices: [Instrument, number][]) {
  const portfolio = { ...EMPTY_PORTFOLIO, instruments: Object.fromEntries([zebra, apple, local].map((each) => [each.id, each])), trades };
  const found = new Map(prices.map(([{ id }, price]) => [id, price]));
  const market: MarketView = {
    quoteOf: (id) => {
      const price = found.get(id);
      return price === undefined ? undefined : { price, previousClose: null, time: 0, delivery: 'live', extended: null };
    },
    rateOf: (currency) => (currency === 'AUD' ? 1 : 1.5),
    rateOn: () => null,
    historyOf: () => null,
  };
  return brokerCheck(summarise(portfolio, market, 'ALL', '2026-02-01').holdings, market);
}

describe('brokerCheck', () => {
  it('shows each stock in its own currency, at the average price paid, without fees', () => {
    // Bought at US$1 = A$1.40, with A$10 in fees each time.
    const { lines } = check([trade(zebra, 'buy', 100, 10, 1_410), trade(zebra, 'buy', 100, 20, 2_810), trade(zebra, 'sell', 50, 30, 2_000)], [[zebra, 12]]);
    expect(lines).toEqual([{ instrument: zebra, units: 150, average: 15, bookCost: 2_250, value: 1_800, profit: -450 }]);
  });

  it('adds up in the home currency at today’s rate, and splits off what the exchange rate and fees did', () => {
    const { bookCost, value, profit, realProfit, difference } = check([trade(zebra, 'buy', 100, 10, 1_410)], [[zebra, 12]]);
    expect([bookCost, value, profit]).toEqual([1_500, 1_800, 300]);
    expect(realProfit).toBe(390);
    expect(difference).toBe(90);
  });

  it('lists by name, as a broker does', () => {
    const { lines } = check([trade(zebra, 'buy', 9, 10, 150), trade(apple, 'buy', 1, 10, 15)], [[zebra, 10], [apple, 10]]);
    expect(lines.map(({ instrument }) => instrument.name)).toEqual(['Anchor Demo', 'Zebra Demo']);
  });

  it('leaves out of every total a stock with no price, or bought at a price that was never recorded', () => {
    const sums = check([trade(zebra, 'buy', 100, 10, 1_410), trade(apple, 'buy', 10, null, 500), trade(local, 'buy', 10, 5, 50)], [[zebra, 12], [apple, 70]]);
    expect(sums).toMatchObject({ bookCost: 1_500, value: 1_800, realProfit: 390, leftOut: ['DEMO2', 'DEMO3'] });
    expect(sums.lines[0]).toMatchObject({ average: null, bookCost: null, value: 700, profit: null });
    expect(sums.lines[1]).toMatchObject({ average: 5, bookCost: 50, value: null, profit: null });
  });

  it('uses the total paid for a stock in the home currency when the price is missing', () => {
    expect(check([trade(local, 'buy', 10, null, 50)], [[local, 6]]).lines[0]).toMatchObject({ average: 5, bookCost: 50, profit: 10 });
  });
});
