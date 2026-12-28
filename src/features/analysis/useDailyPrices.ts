import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { convertSeries, exchangeDate, HOME_CURRENCY, localDate, shownPrice, withLivePrice, type DailyClose, type Instrument } from '../../domain';
import { useWorkspace } from '../hooks';

export interface DailyPrices {
  /** Every daily close, in the home currency at each day's own rate. Changes about once a day. */
  history: readonly DailyClose[];
  /** The same, ending at the live price. */
  days: readonly DailyClose[];
}

const NONE: readonly DailyClose[] = [];

/** Daily prices of some instruments. Whatever is made from `history` need not be worked out again as prices tick. */
export function useDailyPrices(instruments: readonly Instrument[]): DailyPrices[] {
  const { market } = useWorkspace();
  const { quotes, rates, history, view } = market;

  const subscribe = useCallback(
    (listener: () => void) => {
      const stops = [history.subscribeAll(listener), rates.history.subscribeAll(listener), rates.latest.subscribeAll(listener), ...instruments.map(({ id }) => quotes.subscribe(id, listener))];
      return () => stops.forEach((stop) => stop());
    },
    [history, rates, quotes, instruments],
  );
  const historyVersion = useSyncExternalStore(subscribe, () => `${history.version()} ${rates.history.version()}`);
  const prices = useSyncExternalStore(subscribe, () => instruments.map((instrument) => shownPrice(instrument, view)).join(' '));

  const histories = useMemo(
    () => instruments.map(({ id }) => {
      const series = view.historyOf(id);
      return series ? convertSeries(series, HOME_CURRENCY, (date) => view.rateOn(series.currency, date)).closes : NONE;
    }),
    // `historyVersion` stands for the closes and rates read through `view`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [instruments, view, historyVersion],
  );

  return useMemo(
    () => instruments.map((instrument, index) => {
      const known = histories[index] ?? NONE;
      const quote = view.quoteOf(instrument.id);
      const price = shownPrice(instrument, view);
      const live = quote && price !== null ? { date: instrument.kind === 'stock' ? exchangeDate(quote.time) : localDate(quote.time), price } : null;
      return { history: known, days: withLivePrice(known, live) };
    }),
    // `prices` stands for the quotes and rates read through `view`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [instruments, view, histories, prices],
  );
}
