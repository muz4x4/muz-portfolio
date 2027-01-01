import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addToWatchlist, createInstrument, createStockInHome, EMPTY_PORTFOLIO, exchangeTime, localDate, saveSplit, saveTrade, splitId, setTypedPrice, type Portfolio } from '../domain';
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

it('asks for a sold stock’s price only while it is open, or for some days after its last sale', async () => {
  const trade = { instrumentId: stock.id, units: 1, priceEach: 2, totalHome: 2, reference: null, source: 'typed' as const };
  const sold = { ...EMPTY_PORTFOLIO, instruments: { [stock.id]: stock }, trades: [
    { ...trade, id: 'a', side: 'buy' as const, date: '2025-12-01', enteredAt: 1 }, { ...trade, id: 'b', side: 'sell' as const, date: '2025-12-02', enteredAt: 2 },
  ] };
  const market = createMarketData(demoProviders(), createMemoryHistoryCache(), createMemorySettings());
  await market.open(sold);
  market.start();
  await vi.advanceTimersByTimeAsync(3_000);
  expect(market.view.quoteOf(stock.id)).toBeUndefined();
  market.setOpen(stock.id);
  await vi.advanceTimersByTimeAsync(3_000);
  const { time } = market.view.quoteOf(stock.id) ?? { time: 0 };
  expect(time).toBeGreaterThan(0);
  market.setOpen(null);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(market.view.quoteOf(stock.id)?.time).toBe(time);
  await market.stop();
  // 1D counts what was sold on the last day of trading, which needs its price.
  const latest = createMarketData(demoProviders(), createMemoryHistoryCache(), createMemorySettings());
  await latest.open({ ...sold, trades: sold.trades.map((each) => ({ ...each, date: localDate(Date.now()) })) });
  latest.start();
  await vi.advanceTimersByTimeAsync(3_000);
  expect(latest.view.quoteOf(stock.id)).toBeDefined();
  await latest.stop();
});

it('gives every price in today’s units once a split is entered, and goes back when it is taken out', async () => {
  const watched = addToWatchlist(portfolio, createStockInHome(stock));
  const result = saveSplit(watched, { id: splitId(stock.id, '2026-01-06'), instrumentId: stock.id, date: '2026-01-06', newUnits: 10, oldUnits: 1, enteredAt: 1 });
  if (!result.ok) throw new Error(result.problem);
  const intraday = { currency: 'USD' as const, points: [{ time: exchangeTime('2026-01-05', 15, 0), price: 100 }, { time: exchangeTime('2026-01-06', 10, 0), price: 10 }] };
  const daily = { currency: 'USD' as const, closes: [{ date: '2026-01-05', close: 100 }, { date: '2026-01-06', close: 10 }] };
  const providers = { ...demoProviders(), stockQuotes: [], rates: [], history: { daily: () => Promise.resolve(daily), intraday: () => Promise.resolve(intraday) } };
  const market = createMarketData(providers, createMemoryHistoryCache(), createMemorySettings());
  await market.open(result.portfolio);
  market.rates.latest.set('USD', { rate: 2, time: 1 });
  market.quotes.set(stock.id, { price: 100, time: exchangeTime('2026-01-05', 15, 59), previousClose: 98, delivery: 'live', extended: null });
  await vi.advanceTimersByTimeAsync(1_000);

  const quote = market.view.quoteOf(stock.id);
  expect(quote).toMatchObject({ price: 10, previousClose: 9.8 });
  expect(market.view.quoteOf(stock.id)).toBe(quote); // Screens redraw for ever if this changes by itself.
  expect(market.view.quoteOf(`${stock.id}/AUD`)?.price).toBe(20);
  expect(market.view.historyOf(stock.id)?.closes.map(({ close }) => close)).toEqual([10, 10]);
  expect(market.view.historyOf(stock.id)).toBe(market.view.historyOf(stock.id));
  const downloaded = await market.intraday(stock, 5);
  const saved = await market.savedIntraday(stock, 5);
  // Saved just as they came, so taking the split back puts the graph right too.
  expect([downloaded.points, saved?.points]).toEqual([intraday.points, intraday.points]);
  if (!saved) throw new Error('Nothing was saved.');
  expect(market.inOwnCurrency(stock, saved).map(({ price }) => price)).toEqual([10, 10]);
  expect(market.samplesOf(stock.id).map(({ price }) => price)).toEqual([10]);

  market.setPortfolio(watched);
  expect(market.inOwnCurrency(stock, saved).map(({ price }) => price)).toEqual([100, 10]);
  expect(market.view.quoteOf(stock.id)?.price).toBe(100);
  expect(market.view.historyOf(stock.id)?.closes.map(({ close }) => close)).toEqual([100, 10]);
  await market.stop();
});

describe('a stock followed in A$', () => {
  const inHome = createStockInHome(stock);

  it('is priced from the stock at the exchange rate, without the stock being followed', async () => {
    const cache = createMemoryHistoryCache();
    const market = createMarketData(demoProviders(), cache, createMemorySettings());
    await market.open(addToWatchlist(EMPTY_PORTFOLIO, inHome));
    market.start();
    await vi.advanceTimersByTimeAsync(3_000);
    const quote = market.view.quoteOf(inHome.id);
    const source = market.view.quoteOf(stock.id);
    const rateNow = market.view.rateOf('USD') ?? 0;
    expect(rateNow).toBeGreaterThan(1);
    expect(quote?.price).toBeCloseTo((source?.price ?? 0) * rateNow, 1);
    expect((quote?.price ?? 0) / (quote?.previousClose ?? 1)).toBeCloseTo((source?.price ?? 0) / (source?.previousClose ?? 1), 3);
    const history = market.view.historyOf(inHome.id);
    expect(history?.currency).toBe('AUD');
    expect(history?.closes.length).toBeGreaterThan(1000);
    // Kept under the stock, so following both downloads it once.
    expect(await cache.getSeries(stock.id)).toBeDefined();
    expect(await cache.getSeries(inHome.id)).toBeFalsy();
    await market.stop();
  });

  it('asks the feed for the stock once when both are followed', async () => {
    const asked: string[][] = [];
    const providers = demoProviders();
    const stockQuotes = providers.stockQuotes.map((factory): typeof factory => (events) => {
      const provider = factory(events);
      return { ...provider, setInstruments: (wanted) => { asked.push(wanted.map(({ id }) => id)); provider.setInstruments(wanted); } };
    });
    const market = createMarketData({ ...providers, stockQuotes }, createMemoryHistoryCache(), createMemorySettings());
    await market.open(addToWatchlist(addToWatchlist(EMPTY_PORTFOLIO, stock), inHome));
    market.start();
    expect(asked.at(-1)).toEqual([stock.id]);
    await market.stop();
  });

  it('moves with the exchange rate when the stock stands still, and settles', async () => {
    const market = createMarketData({ ...demoProviders(), stockQuotes: [], rates: [] }, createMemoryHistoryCache(), createMemorySettings());
    await market.open(addToWatchlist(EMPTY_PORTFOLIO, inHome));
    const time = Date.now();
    market.quotes.set(stock.id, { price: 100, time, previousClose: 80, delivery: 'live', extended: { price: 110, time, session: 'after-hours' } });
    market.rates.latest.set('USD', { rate: 1.5, time });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(market.view.quoteOf(inHome.id)).toMatchObject({ price: 150, previousClose: 120, extended: { price: 165 } });
    market.rates.latest.set('USD', { rate: 1.6, time });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(market.view.quoteOf(inHome.id)?.price).toBe(160);
    const told = market.quotes.version();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(market.quotes.version()).toBe(told);
  });
});
