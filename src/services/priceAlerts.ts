import { shownPrice, watchAlert, type AlertWatch, type Portfolio, type PriceAlert, type Timestamp } from '../domain';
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
  add(instrumentId: string, price: number): void;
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
  const list = createStore<readonly PriceAlert[]>((await settings.get('priceAlerts')) ?? []);
  const notices = createStore<readonly AlertNotice[]>([]);
  const watches = new Map<string, AlertWatch>();

  function check(): void {
    for (const { id, instrumentId, price: alertPrice } of list.get()) {
      const instrument = portfolio.get().portfolio.instruments[instrumentId];
      const price = instrument ? shownPrice(instrument, market.view) : null;
      if (price === null) continue;
      const { watch, hasCrossed } = watchAlert(watches.get(id), alertPrice, price);
      watches.set(id, watch);
      if (!hasCrossed) continue;
      const notice = { id: crypto.randomUUID(), instrumentId, alertPrice, price, isAbove: watch.isAbove, at: now() };
      notices.set([...notices.get(), notice].slice(-MOST_NOTICES));
    }
  }

  function change(alerts: readonly PriceAlert[]): void {
    list.set(alerts);
    void settings.set('priceAlerts', alerts);
    check();
  }

  const stops = [market.quotes.subscribeAll(check), market.rates.latest.subscribeAll(check)];
  // The last prices kept from before count as seen, so a crossing while the app was closed is told on opening it.
  check();

  return {
    list,
    add: (instrumentId, price) => change([...list.get(), { id: crypto.randomUUID(), instrumentId, price }]),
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
