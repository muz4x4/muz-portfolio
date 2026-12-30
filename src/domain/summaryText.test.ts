import { expect, it } from 'vitest';
import { createIndicator, createInstrument } from './instrument';
import { addToWatchlist, EMPTY_PORTFOLIO } from './portfolio';
import type { MarketView } from './portfolioSummary';
import { writeSummary } from './summaryText';
import type { Portfolio, Trade } from './types';

const one = createInstrument('stock', 'DEMO1', 'Demo Company One', 'USD');
const two = createInstrument('stock', 'DEMO2', 'Demo Company Two', 'USD');
const trade = (id: string, side: Trade['side'], units: number, priceEach: number, totalHome: number, instrumentId = one.id): Trade =>
  ({ id, instrumentId, side, units, priceEach, totalHome, date: '2026-01-05', reference: 'SECRET-REF', source: 'file', enteredAt: Number(id) });
const portfolio: Portfolio = {
  ...EMPTY_PORTFOLIO,
  instruments: { [one.id]: one, [two.id]: two },
  // The made-up example in the help: 100 bought at US$10 when US$1 cost $1.50, then 40 sold at US$12.
  trades: [trade('1', 'buy', 100, 10, 1_500), trade('2', 'sell', 40, 12, 720)],
  cashEntries: [{ id: 'c', balance: -20.5, enteredAt: 0, note: 'SECRET-NOTE' }],
};
const market: MarketView = {
  quoteOf: (id) => (id === one.id ? { price: 12, previousClose: 10, time: Date.UTC(2026, 0, 6, 1, 30), delivery: 'live', extended: null } : undefined),
  rateOf: () => 1.4, rateOn: () => 1.4, historyOf: () => null,
};
const write = (data: Portfolio) => writeSummary(data, market, '2026-01-06', Date.UTC(2026, 0, 6, 2));

it('gives the totals, the real profit and each holding', () => {
  const text = write(portfolio);
  for (const line of [
    'Written by the Muz Portfolio app at 2026-01-06 02:00 UTC.', 'Total: $987.50', 'Stocks: $1,008.00', 'Cash: -$20.50', 'Change today: +$168.00 (+20.0%)',
    'Profit on stocks sold: +$120.00', 'Profit on stocks still held: +$108.00', 'Total profit: +$228.00',
    '- DEMO1 (Demo Company One): 60 units; value $1,008.00 (100.0% of stocks); price USD 12.00 at 2026-01-06 01:30 UTC; average price paid USD 10.00; cost $900.00; profit +$108.00 (+12.0%); today +$168.00 (+20.0%)',
  ]) expect(text.split('\n')).toContain(line);
});

it('lists what is watched, with no units or values', () => {
  const text = write({ ...portfolio, watchlist: [two.id] });
  expect(text).toContain('Watchlist, followed but not necessarily held:\n- DEMO2 (Demo Company Two): a stock priced in USD\n');
  expect(write(portfolio)).toContain('Watchlist: none');
});

it('leaves out indicators, which are levels and not something watched', () => {
  const index = createIndicator('DEMO500', 'Demo 500');
  expect(write(addToWatchlist(portfolio, index))).toContain('Watchlist: none');
});

it('never holds a broker’s reference or a note', () => expect(write(portfolio)).not.toContain('SECRET'));

it('says what is missing, and never puts zero in its place', () => {
  const text = write({ ...portfolio, cashEntries: [], trades: [...portfolio.trades, trade('3', 'buy', 5, 20, 150, two.id)] });
  expect(text).toContain('Cash: not entered');
  expect(text).toContain('Stocks: $1,008.00, leaving out 1 with no price');
  expect(text).toContain('- DEMO2 (Demo Company Two): 5 units; value unknown; no price yet; average price paid USD 20.00; cost $150.00\n');
  expect(write(EMPTY_PORTFOLIO)).toContain('Holdings: none');
});
