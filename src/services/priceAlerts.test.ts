import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { addToWatchlist, createInstrument, EMPTY_PORTFOLIO, type CurrencyCode, type Quote } from '../domain';
import { createMemorySettings, type SettingsStore } from '../storage';
import type { MarketData } from './marketData';
import { createPriceAlerts } from './priceAlerts';
import { createKeyedStore, createStore } from './store';

const stock = createInstrument('stock', 'DEMO1', 'Demo Company 1', 'USD');
const portfolio = createStore({ portfolio: addToWatchlist(EMPTY_PORTFOLIO, stock) });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** A market where one US dollar is A$2. */
function open(settings: SettingsStore, firstPrice: number) {
  const quotes = createKeyedStore<Quote>(0);
  const latest = createKeyedStore<{ rate: number; time: number }>(0);
  const show = async (price: number) => {
    quotes.set(stock.id, { price, time: 1, previousClose: null, delivery: 'live', extended: null });
    await vi.advanceTimersByTimeAsync(1);
  };
  const view = { quoteOf: quotes.get, rateOf: (currency: CurrencyCode) => (currency === 'USD' ? 2 : 1) };
  void show(firstPrice);
  const market = { quotes, rates: { latest }, view } as unknown as MarketData;
  return { show, create: () => createPriceAlerts(market, portfolio, settings, () => 5) };
}

it('tells once when the price in A$ crosses the line, whichever screen is open', async () => {
  const { show, create } = open(createMemorySettings(), 49);
  const alerts = await create();
  alerts.add(stock.id, 100);
  await show(49.5);
  expect(alerts.notices.get()).toEqual([]);
  await show(51);
  await show(52);
  expect(alerts.notices.get()).toMatchObject([{ instrumentId: stock.id, alertPrice: 100, price: 102, isAbove: true, at: 5 }]);
  alerts.dismiss(alerts.notices.get()[0]?.id ?? '');
  expect(alerts.notices.get()).toEqual([]);
});

it('does not take moving the line past the price for a crossing', async () => {
  const { show, create } = open(createMemorySettings(), 49);
  const alerts = await create();
  alerts.add(stock.id, 100);
  alerts.move(alerts.list.get()[0]?.id ?? '', 90);
  await show(49.1);
  expect(alerts.notices.get()).toEqual([]);
  await show(44);
  expect(alerts.notices.get()).toMatchObject([{ alertPrice: 90, isAbove: false }]);
});

it('remembers alerts, and tells on opening of one crossed while the app was closed', async () => {
  const settings = createMemorySettings();
  const before = await open(settings, 49).create();
  before.add(stock.id, 100);
  before.close();

  const { show, create } = open(settings, 49);
  const after = await create();
  expect(after.list.get()).toMatchObject([{ instrumentId: stock.id, price: 100 }]);
  await show(60);
  expect(after.notices.get()).toHaveLength(1);
});

it('forgets a removed alert and stops watching once closed', async () => {
  const settings = createMemorySettings();
  const { show, create } = open(settings, 49);
  const alerts = await create();
  alerts.add(stock.id, 100);
  alerts.close();
  await show(60);
  expect(alerts.notices.get()).toEqual([]);
  alerts.remove(alerts.list.get()[0]?.id ?? '');
  expect(await settings.get('priceAlerts')).toEqual([]);
});
