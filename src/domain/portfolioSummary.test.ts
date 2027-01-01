import { describe, expect, it } from 'vitest';
import { createInstrument } from './instrument';
import { currentPoint, splitProfit } from './portfolioHistory';
import { summarise, type MarketView } from './portfolioSummary';
import { EMPTY_PORTFOLIO } from './portfolio';
import type { Portfolio, Quote, Trade } from './types';

const a = createInstrument('stock', 'DEMO1', '', 'USD');
const b = createInstrument('stock', 'DEMO2', '', 'USD');
const gone = createInstrument('stock', 'DEMO3', '', 'USD');
const trade = (id: string, instrumentId: string, side: Trade['side'], units: number, totalHome: number): Trade =>
  ({ id, instrumentId, side, units, totalHome, date: '2026-01-05', priceEach: null, reference: null, source: 'typed', enteredAt: Number(id) });
const quote = (price: number, previousClose: number): Quote => ({ price, previousClose, time: Date.UTC(2026, 0, 9, 21), delivery: 'live', extended: null });

const portfolio: Portfolio = {
  ...EMPTY_PORTFOLIO,
  instruments: { [a.id]: a, [b.id]: b, [gone.id]: gone },
  trades: [trade('1', a.id, 'buy', 10, 100), trade('2', b.id, 'buy', 10, 500), trade('3', gone.id, 'buy', 1, 10), trade('4', gone.id, 'sell', 1, 20)],
  cashEntries: [{ id: 'c', balance: 1_000, enteredAt: 0, note: null }],
};
const market = (quotes: Record<string, Quote>): MarketView => ({
  quoteOf: (id) => quotes[id],
  rateOf: () => 2,
  rateOn: () => 2,
  historyOf: () => null,
});

describe('summarise', () => {
  const both = market({ [a.id]: quote(10, 9), [b.id]: quote(30, 32) });

  it('adds stocks and cash, with the largest holding first and nothing sold out', () => {
    const summary = summarise(portfolio, both, '1D', '2026-01-10');
    expect(summary.holdings.map((h) => h.instrument.symbol)).toEqual(['DEMO2', 'DEMO1']);
    expect(summary).toMatchObject({ stocksValue: 800, cash: 1_000, total: 1_800, missingPrices: 0 });
  });

  it('measures return on stocks only, so cash does not water it down', () => {
    const { gain } = summarise(portfolio, both, '1D', '2026-01-10');
    expect(gain).toMatchObject({ amount: -20, base: 820 });
  });

  it('makes ALL the same as the total profit under the arrow', () => {
    const { gain } = summarise(portfolio, both, 'ALL', '2026-01-10');
    expect(gain.amount).toBe(210);
    expect(gain.amount).toBeCloseTo(splitProfit(portfolio, currentPoint(portfolio, both, Date.parse('2026-01-10T00:00:00Z'))).total);
  });

  it('leaves out a stock with no price and says so', () => {
    const summary = summarise(portfolio, market({ [a.id]: quote(10, 9) }), '1D', '2026-01-10');
    expect(summary).toMatchObject({ total: 1_200, missingPrices: 1 });
    expect(summary.holdings.at(-1)).toMatchObject({ value: null, gain: null });
  });

  it('is an honest nothing for an empty portfolio', () => {
    expect(summarise(EMPTY_PORTFOLIO, both, '1D', '2026-01-10')).toMatchObject({ holdings: [], total: 0, cash: null });
  });
});
