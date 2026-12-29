import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { addToWatchlist, createInstrument, EMPTY_PORTFOLIO, exchangeTime, saveSplit, splitId, type CurrencyCode, type Quote } from '../domain';
import { createMemorySettings, type SettingsStore } from '../storage';
import { createChoices } from './choices';
import type { MarketData } from './marketData';
import { createPriceAlerts } from './priceAlerts';
import { createKeyedStore, createStore } from './store';

const stock = createInstrument('stock', 'DEMO1', 'Demo Company 1', 'USD');
const portfolio = createStore({ portfolio: addToWatchlist(EMPTY_PORTFOLIO, stock) });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

/** A market where one US dollar is A$2. */
function open(settings: SettingsStore, firstPrice: number, isRateKnown = () => true) {
  const quotes = createKeyedStore<Quote>(0);
  const latest = createKeyedStore<{ rate: number; time: number }>(0);
  const show = async (price: number) => {
    quotes.set(stock.id, { price, time: 1, previousClose: null, delivery: 'live', extended: null });
    await vi.advanceTimersByTimeAsync(1);
  };
  const view = { quoteOf: quotes.get, rateOf: (currency: CurrencyCode) => (currency !== 'USD' ? 1 : isRateKnown() ? 2 : null) };
  void show(firstPrice);
  const market = { quotes, rates: { latest }, view } as unknown as MarketData;
  const showRate = () => latest.set('USD', { rate: 2, time: 1 });
  return { show, showRate, create: async () => createPriceAlerts(market, portfolio, await createChoices(settings), undefined, () => 5) };
}

it('tells once when the price in its own currency crosses the line, whichever screen is open', async () => {
  const { show, create } = open(createMemorySettings(), 49);
  const alerts = await create();
  alerts.add(stock, 50);
  await show(49.5);
  expect(alerts.notices.get()).toEqual([]);
  await show(51);
  await show(52);
  expect(alerts.notices.get()).toMatchObject([{ instrumentId: stock.id, alertPrice: 50, price: 51, isAbove: true, at: 5 }]);
  alerts.dismiss(alerts.notices.get()[0]?.id ?? '');
  expect(alerts.notices.get()).toEqual([]);
});

it('does not take moving the line past the price for a crossing', async () => {
  const { show, create } = open(createMemorySettings(), 49);
  const alerts = await create();
  alerts.add(stock, 50);
  alerts.move(alerts.list.get()[0]?.id ?? '', 45);
  await show(49.1);
  expect(alerts.notices.get()).toEqual([]);
  await show(44);
  expect(alerts.notices.get()).toMatchObject([{ alertPrice: 45, isAbove: false }]);
});

it('moves an alert set before a split with the price, and not one set after', async () => {
  vi.setSystemTime(exchangeTime('2026-01-05', 12, 0));
  const { show, create } = open(createMemorySettings(), 490);
  const alerts = await create();
  const before = portfolio.get();
  alerts.add(stock, 500);
  vi.setSystemTime(exchangeTime('2026-01-06', 12, 0));
  await show(49);
  alerts.add(stock, 51);
  const result = saveSplit(before.portfolio, { id: splitId(stock.id, '2026-01-06'), instrumentId: stock.id, date: '2026-01-06', newUnits: 10, oldUnits: 1, enteredAt: 1 });
  if (!result.ok) throw new Error(result.problem);
  portfolio.set({ portfolio: result.portfolio });
  expect(alerts.list.get().map(({ price }) => price)).toEqual([50, 51]);
  expect(alerts.notices.get()).toEqual([]);
  await show(50.5);
  expect(alerts.notices.get()).toMatchObject([{ alertPrice: 50, isAbove: true }]);
  portfolio.set(before);
  expect(alerts.list.get().map(({ price }) => price)).toEqual([500, 51]);
  alerts.close();
});

it('remembers alerts, and tells on opening of one crossed while the app was closed', async () => {
  const settings = createMemorySettings();
  const before = await open(settings, 49).create();
  before.add(stock, 50);
  before.close();

  const { show, create } = open(settings, 49);
  const after = await create();
  expect(after.list.get()).toMatchObject([{ instrumentId: stock.id, price: 50, currency: 'USD' }]);
  await show(60);
  expect(after.notices.get()).toHaveLength(1);
});

it('forgets a removed alert and stops watching once closed', async () => {
  const settings = createMemorySettings();
  const { show, create } = open(settings, 49);
  const alerts = await create();
  alerts.add(stock, 50);
  alerts.close();
  await show(60);
  expect(alerts.notices.get()).toEqual([]);
  alerts.remove(alerts.list.get()[0]?.id ?? '');
  expect(await settings.get('priceAlerts')).toEqual([]);
});

it('puts an alert saved in A$ by an earlier version into the stock’s own currency, once the rate is known', async () => {
  const settings = createMemorySettings();
  const old = { id: 'old', instrumentId: stock.id, price: 100 };
  await settings.set('priceAlerts', [old]);
  let isRateKnown = false;
  const { show, showRate, create } = open(settings, 49, () => isRateKnown);
  const alerts = await create();
  expect(alerts.list.get()).toEqual([]);
  alerts.add(stock, 70);
  expect(await settings.get('priceAlerts')).toContainEqual(old);

  isRateKnown = true;
  showRate();
  await vi.advanceTimersByTimeAsync(1);
  expect(alerts.list.get()).toContainEqual({ ...old, price: 50, currency: 'USD' });
  expect(await settings.get('priceAlerts')).toEqual(alerts.list.get());
  await show(51);
  expect(alerts.notices.get()).toMatchObject([{ alertPrice: 50, price: 51 }]);
});
