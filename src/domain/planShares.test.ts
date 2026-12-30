import { expect, it } from 'vitest';
import { addDays } from './dates';
import { createCoin, createInstrument } from './instrument';
import { exchangeTime } from './marketHours';
import { listPlanShares } from './planShares';
import { EMPTY_PORTFOLIO } from './portfolio';
import type { MarketView } from './portfolioSummary';
import type { Instrument, Portfolio, Quote, Trade } from './types';

const demo = createInstrument('stock', 'DEMO1', 'Demo One', 'USD');
const other = createInstrument('stock', 'DEMO2', 'Demo Two', 'USD');
const coin = createCoin('BTC', 'Bitcoin', 'USD');
const TODAY = '2026-06-10';
const trade = (instrument: Instrument, side: Trade['side'], units: number, priceEach: number, date: string): Trade =>
  ({ id: `${instrument.id} ${date} ${side}`, instrumentId: instrument.id, side, units, priceEach, totalHome: units * priceEach * 1.5, date, reference: null, source: 'typed', enteredAt: 1 });
const portfolioOf = (trades: Trade[], more: Partial<Portfolio> = {}): Portfolio =>
  ({ ...EMPTY_PORTFOLIO, instruments: Object.fromEntries([demo, other, coin].map((each) => [each.id, each])), trades, ...more });
const marketOf = (price: number, lastDay = addDays(TODAY, -1)): MarketView => ({
  quoteOf: (id) => (id === other.id ? undefined : { price, time: exchangeTime(TODAY, 15, 0), previousClose: null, delivery: 'live', extended: null }),
  rateOf: () => 1.5,
  rateOn: () => 1.5,
  historyOf: () => ({ currency: 'USD', closes: Array.from({ length: 30 }, (_, index) => ({ date: addDays(lastDay, index - 29), close: 10 + (index % 2) })) }),
});

const NOW = exchangeTime(TODAY, 15, 0);
const list = (portfolio: Portfolio, market: MarketView) => listPlanShares(portfolio, market, NOW);

it('gives each share its price, its signal and how it compares with past trades', () => {
  const trades = [trade(demo, 'buy', 100, 10, '2026-01-05'), trade(demo, 'sell', 50, 40, '2026-02-05')];
  const { shares } = list(portfolioOf(trades), marketOf(20));
  expect(shares).toMatchObject([{ units: 50, price: 20, priceHome: 30, sincePaid: 100, sinceSold: -50 }]);
  // The live price ends the history, so a jump today counts.
  expect(shares[0]?.signal?.band).toBeGreaterThan(1);
});

it('compares with past trades in today’s units after a split', () => {
  const trades = [trade(demo, 'buy', 100, 100, '2026-01-05'), trade(demo, 'sell', 50, 400, '2026-02-05')];
  const splits = [{ id: 's', instrumentId: demo.id, date: '2026-03-02', newUnits: 10, oldUnits: 1, enteredAt: 1 }];
  expect(list(portfolioOf(trades, { splits }), marketOf(20)).shares).toMatchObject([{ units: 500, sincePaid: 100, sinceSold: -50 }]);
});

it('leaves out what has no price or no whole units, and what was sold', () => {
  const trades = [trade(other, 'buy', 5, 10, '2026-01-05'), trade(coin, 'buy', 0.5, 10, '2026-01-05'), trade(demo, 'buy', 5, 10, '2026-01-05'), trade(demo, 'sell', 5, 10, '2026-01-06')];
  expect(list(portfolioOf(trades), marketOf(20))).toEqual({ shares: [], leftOut: ['DEMO2', 'BTC'], isPriceMissing: true });
  expect(list(portfolioOf(trades.slice(1)), marketOf(20)).isPriceMissing).toBe(false);
});

it('reads nothing into a history with a gap before today', () => {
  expect(list(portfolioOf([trade(demo, 'buy', 5, 10, '2026-01-05')]), marketOf(20, '2026-05-01')).shares[0]?.signal).toBeNull();
});

it('counts a big move while the market is closed', () => {
  const calm = marketOf(10.5);
  const quote = { ...calm.quoteOf(demo.id), extended: { price: 8, time: exchangeTime(TODAY, 17, 0), session: 'after-hours' } } as Quote;
  const held = portfolioOf([trade(demo, 'buy', 5, 10, '2026-01-05')]);
  expect(list(held, calm).shares[0]).toMatchObject({ drop: null, jump: null });
  expect(list(held, { ...calm, quoteOf: () => quote }).shares[0]).toMatchObject({ price: 10.5, drop: { date: TODAY, clearOn: '2026-06-12' }, jump: null });
});
