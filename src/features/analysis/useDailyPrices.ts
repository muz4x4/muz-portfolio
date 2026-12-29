import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { convertSeries, crossRate, exchangeDate, localDate, withLivePrice, type CurrencyCode, type DailyClose, type Instrument, type MarketView } from '../../domain';
import { usePortfolio, useWorkspace } from '../hooks';

export interface DailyPrices {
  /** Every daily close, in one currency at each day's own rate. Changes about once a day. */
  history: readonly DailyClose[];
  /** The same, ending at the live price. */
  days: readonly DailyClose[];
}

const NONE: readonly DailyClose[] = [];

/** Daily prices of some instruments, all in one currency so that they can be compared. Whatever is made from `history` need not be worked out again as prices tick. */
export function useDailyPrices(instruments: readonly Instrument[], currency: CurrencyCode): DailyPrices[] {
  const { market } = useWorkspace();
  const { quotes, rates, history, view } = market;
  const { splits } = usePortfolio();

  const subscribe = useCallback(
    (listener: () => void) => {
      const stops = [history.subscribeAll(listener), rates.history.subscribeAll(listener), rates.latest.subscribeAll(listener), ...instruments.map(({ id }) => quotes.subscribe(id, listener))];
      return () => stops.forEach((stop) => stop());
    },
    [history, rates, quotes, instruments],
  );
  const historyVersion = useSyncExternalStore(subscribe, () => `${history.version()} ${rates.history.version()}`);
  const prices = useSyncExternalStore(subscribe, () => instruments.map((instrument) => priceIn(currency, instrument, view)).join(' '));

  const histories = useMemo(
    () => instruments.map(({ id, kind }) => {
      const series = view.historyOf(id);
      if (!series) return NONE;
      // An exchange rate is shown as itself.
      return kind === 'currency' ? series.closes : convertSeries(series, currency, (date) => crossRate(series.currency, currency, (each) => view.rateOn(each, date))).closes;
    }),
    // `historyVersion` and `splits` stand for the closes and rates read through `view`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [instruments, currency, view, historyVersion, splits],
  );

  return useMemo(
    () => instruments.map((instrument, index) => {
      const known = histories[index] ?? NONE;
      const quote = view.quoteOf(instrument.id);
      const price = priceIn(currency, instrument, view);
      const live = quote && price !== null ? { date: instrument.kind === 'stock' ? exchangeDate(quote.time) : localDate(quote.time), price } : null;
      return { history: known, days: withLivePrice(known, live) };
    }),
    // `prices` stands for the quotes and rates read through `view`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [instruments, currency, view, histories, prices, splits],
  );
}

function priceIn(currency: CurrencyCode, instrument: Instrument, view: Pick<MarketView, 'quoteOf' | 'rateOf'>): number | null {
  const quote = view.quoteOf(instrument.id);
  const rate = instrument.kind === 'currency' ? 1 : crossRate(instrument.currency, currency, view.rateOf);
  return !quote || rate === null ? null : quote.price * rate;
}
