import { upgradeAlert, watchAlert, type AlertWatch, type Instrument, type Portfolio, type PriceAlert, type Timestamp } from '../domain';
import type { SettingsStore } from '../storage';
import type { MarketData } from './marketData';
import { createStore, type Store } from './store';

/** A price has crossed an alert. Shown until the user dismisses it. */
export interface AlertNotice {
  id: string;
  instrumentId: string;
  /** The alert's price, and the price that crossed it. */
  alertPrice: number;
  price: number;
  isAbove: boolean;
  at: Timestamp;
}

/**
 * Prices the user wants to hear about. They are watched here, not on a screen, so a notice comes
 * whichever screen is open. There is no server, so nothing is watched while the app is closed or hidden.
 */
export interface PriceAlerts {
  list: Store<readonly PriceAlert[]>;
  /** The price is in the instrument's own currency, like every price on screen. */
  add(instrument: Pick<Instrument, 'id' | 'currency'>, price: number): void;
  move(id: string, price: number): void;
  remove(id: string): void;
  notices: Store<readonly AlertNotice[]>;
  dismiss(noticeId: string): void;
  close(): void;
}

const MOST_NOTICES = 3;

export async function createPriceAlerts(
  market: Pick<MarketData, 'quotes' | 'rates' | 'view'>,
  portfolio: Store<{ portfolio: Portfolio }>,
  settings: SettingsStore,
  now: () => Timestamp = Date.now,
): Promise<PriceAlerts> {
  const saved = (await settings.get('priceAlerts')) ?? [];
  const list = createStore<readonly PriceAlert[]>(saved.filter(({ currency }) => currency !== undefined));
  /** Old alerts in the home currency, kept aside until an exchange rate can put them in the stock's own. */
  let waiting = saved.filter(({ currency }) => currency === undefined);
  const notices = createStore<readonly AlertNotice[]>([]);
  const watches = new Map<string, AlertWatch>();

  function save(): void {
    void settings.set('priceAlerts', [...list.get(), ...waiting]);
  }

  function upgradeWaiting(): void {
    if (waiting.length === 0) return;
    const { instruments } = portfolio.get().portfolio;
    const upgraded = waiting.flatMap((alert) => {
      const instrument = instruments[alert.instrumentId];
      return (instrument && upgradeAlert(alert, instrument, market.view)) ?? [];
    });
    if (upgraded.length === 0) return;
    const ids = new Set(upgraded.map(({ id }) => id));
    waiting = waiting.filter(({ id }) => !ids.has(id));
    list.set([...list.get(), ...upgraded]);
    save();
  }

  function check(): void {
    upgradeWaiting();
    for (const { id, instrumentId, price: alertPrice } of list.get()) {
      const price = market.view.quoteOf(instrumentId)?.price;
      if (price === undefined) continue;
      const { watch, hasCrossed } = watchAlert(watches.get(id), alertPrice, price);
      watches.set(id, watch);
      if (!hasCrossed) continue;
      const notice = { id: crypto.randomUUID(), instrumentId, alertPrice, price, isAbove: watch.isAbove, at: now() };
      notices.set([...notices.get(), notice].slice(-MOST_NOTICES));
    }
  }

  function change(alerts: readonly PriceAlert[]): void {
    list.set(alerts);
    save();
    check();
  }

  const stops = [market.quotes.subscribeAll(check), market.rates.latest.subscribeAll(check)];
  // The last prices kept from before count as seen, so a crossing while the app was closed is told on opening it.
  check();

  return {
    list,
    add: ({ id: instrumentId, currency }, price) => change([...list.get(), { id: crypto.randomUUID(), instrumentId, price, currency }]),
    move(id, price) {
      // A moved line starts afresh. Dragging it past the price is not a crossing.
      watches.delete(id);
      change(list.get().map((alert) => (alert.id === id ? { ...alert, price } : alert)));
    },
    remove: (id) => change(list.get().filter((alert) => alert.id !== id)),
    notices,
    dismiss: (noticeId) => notices.set(notices.get().filter(({ id }) => id !== noticeId)),
    close: () => stops.forEach((stop) => stop()),
  };
}
