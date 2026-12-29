import { alertKey, exchangeDate, splitsOf, unitsNow, upgradeAlert, watchAlert, type AlertWatch, type Instrument, type Portfolio, type PriceAlert, type Timestamp } from '../domain';
import type { ChoiceStore } from './choices';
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

export function createPriceAlerts(
  market: Pick<MarketData, 'quotes' | 'rates' | 'view'>,
  portfolio: Store<{ portfolio: Portfolio }>,
  choices: Pick<ChoiceStore, 'get' | 'subscribe' | 'change' | 'records'>,
  /** Told when the user adds, moves or removes one. */
  onEdit: () => void = () => undefined,
  now: () => Timestamp = Date.now,
): PriceAlerts {
  /** Old alerts in the home currency are left out until an exchange rate can put them in the stock's own. */
  const ready = () => choices.get().alerts.filter(({ currency }) => currency !== undefined).map(inUnitsToday);

  /** An alert set before a split moves with the price. Worked out each time, so taking the split back puts it right too. */
  function inUnitsToday(alert: PriceAlert): PriceAlert {
    const splits = splitsOf(portfolio.get().portfolio.splits, alert.instrumentId);
    if (splits.length === 0) return alert;
    const setAt = choices.records()[alertKey(alert.id)]?.changedAt ?? 0;
    return { ...alert, price: alert.price / unitsNow(1, exchangeDate(setAt), splits) };
  }

  const list = createStore<readonly PriceAlert[]>(ready());
  const notices = createStore<readonly AlertNotice[]>([]);
  /** A moved line starts afresh, wherever it was moved. Moving it past the price is not a crossing. */
  const watches = new Map<string, { alertPrice: number; watch: AlertWatch }>();

  function upgradeWaiting(): void {
    const { alerts } = choices.get();
    if (alerts.every(({ currency }) => currency !== undefined)) return;
    const { instruments } = portfolio.get().portfolio;
    const upgraded = alerts.map((alert) => {
      const instrument = instruments[alert.instrumentId];
      return (instrument && upgradeAlert(alert, instrument, market.view)) ?? alert;
    });
    if (upgraded.some((alert, place) => alert !== alerts[place])) choices.change({ alerts: upgraded });
  }

  function check(): void {
    upgradeWaiting();
    for (const { id, instrumentId, price: alertPrice } of list.get()) {
      const price = market.view.quoteOf(instrumentId)?.price;
      if (price === undefined) continue;
      const known = watches.get(id);
      const { watch, hasCrossed } = watchAlert(known?.alertPrice === alertPrice ? known.watch : undefined, alertPrice, price);
      watches.set(id, { alertPrice, watch });
      if (!hasCrossed) continue;
      const notice = { id: crypto.randomUUID(), instrumentId, alertPrice, price, isAbove: watch.isAbove, at: now() };
      notices.set([...notices.get(), notice].slice(-MOST_NOTICES));
    }
  }

  function edit(change: (alerts: readonly PriceAlert[]) => readonly PriceAlert[]): void {
    choices.change({ alerts: change(choices.get().alerts) });
    onEdit();
  }

  function follow(): void {
    list.set(ready());
    check();
  }

  let { splits } = portfolio.get().portfolio;
  const followSplits = () => {
    if (portfolio.get().portfolio.splits === splits) return;
    ({ splits } = portfolio.get().portfolio);
    follow();
  };
  const stops = [choices.subscribe(follow), portfolio.subscribe(followSplits), market.quotes.subscribeAll(check), market.rates.latest.subscribeAll(check)];
  // The last prices kept from before count as seen, so a crossing while the app was closed is told on opening it.
  check();

  return {
    list,
    add: ({ id: instrumentId, currency }, price) => edit((alerts) => [...alerts, { id: crypto.randomUUID(), instrumentId, price, currency }]),
    move: (id, price) => edit((alerts) => alerts.map((alert) => (alert.id === id ? { ...alert, price } : alert))),
    remove: (id) => edit((alerts) => alerts.filter((alert) => alert.id !== id)),
    notices,
    dismiss: (noticeId) => notices.set(notices.get().filter(({ id }) => id !== noticeId)),
    close: () => stops.forEach((stop) => stop()),
  };
}
