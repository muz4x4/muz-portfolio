import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { addToWatchlist, createInstrument, EMPTY_PORTFOLIO, saveTrade, setTypedPrice, type Portfolio } from '../domain';
import { demoInstrument, demoProviders } from '../providers';
import { createMemoryHistoryCache, createMemorySettings } from '../storage';
import { createMarketData } from './marketData';

const stock = demoInstrument(0);
const rate = createInstrument('currency', 'AUD/USD', 'AUD/USD', 'USD');
const uncovered = createInstrument('stock', 'DEMOX', 'Demo Unlisted', 'CAD', 'typed');

let portfolio: Portfolio;
beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2026-01-07T02:00:00Z') });
  const result = saveTrade(addToWatchlist(EMPTY_PORTFOLIO, rate), uncovered, {
    id: 'a', instrumentId: uncovered.id, side: 'opening', units: 1, priceEach: 2, totalHome: 2, date: '2026-01-06', reference: null, source: 'typed', enteredAt: 1,
  });
  if (!result.ok) throw new Error(result.problem);
  portfolio = setTypedPrice(addToWatchlist(result.portfolio, stock), uncovered.id, { price: 3, enteredAt: 9 });
});
afterEach(() => void vi.useRealTimers());

it('gives every instrument a price, from a feed, an exchange rate or the user', async () => {
  const settings = createMemorySettings();
  const market = createMarketData(demoProviders(), createMemoryHistoryCache(), settings);
  await market.open(portfolio);
  market.start();
  await vi.advanceTimersByTimeAsync(2_000);
  expect(market.view.quoteOf(stock.id)?.price).toBeGreaterThan(0);
  expect(market.view.quoteOf(rate.id)?.price).toBeCloseTo(0.7);
  expect(market.view.quoteOf(uncovered.id)).toMatchObject({ price: 3, delivery: 'typed' });
  expect(market.view.historyOf(stock.id)?.closes.length).toBeGreaterThan(1000);

  await market.stop();
  const offline = createMarketData({ ...demoProviders(), stockQuotes: [], history: null }, createMemoryHistoryCache(), settings);
  await offline.open(portfolio);
  expect(offline.view.quoteOf(stock.id)?.price).toBeGreaterThan(0); // The last known price.
});

it('keeps the last exchange rate, so totals do not jump when the app opens offline', async () => {
  const settings = createMemorySettings();
  const online = createMarketData(demoProviders(), createMemoryHistoryCache(), settings);
  await online.open(portfolio);
  online.start();
  await vi.advanceTimersByTimeAsync(2_000);
  const rateBefore = online.view.rateOf('USD');
  await online.stop();

  const offline = createMarketData({ ...demoProviders(), rates: [] }, createMemoryHistoryCache(), settings);
  await offline.open(portfolio);
  expect(rateBefore).not.toBeNull();
  expect(offline.view.rateOf('USD')).toBe(rateBefore);
});
