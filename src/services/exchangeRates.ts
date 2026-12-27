import { closeOn, HOME_CURRENCY, localDate, subtractMonths, type CurrencyCode, type DailySeries, type IsoDate, type Timestamp } from '../domain';
import type { ProviderSet } from '../providers';
import type { HistoryCache } from '../storage';
import { createKeyedStore, type KeyedStore } from './store';

const YEARS_KEPT = 11;

export interface ExchangeRate {
  /** Home currency per unit of the other currency. */
  rate: number;
  time: Timestamp;
}

export interface ExchangeRates {
  latest: KeyedStore<ExchangeRate>;
  history: KeyedStore<DailySeries>;
  rateOf(currency: CurrencyCode): number | null;
  rateOn(currency: CurrencyCode, date: IsoDate): number | null;
  refresh(currencies: readonly CurrencyCode[]): Promise<void>;
}

export function createExchangeRates(
  providers: Pick<ProviderSet, 'rates' | 'rateHistory'>,
  cache: HistoryCache,
  now: () => Timestamp = Date.now,
): ExchangeRates {
  const latest = createKeyedStore<ExchangeRate>(0);
  const history = createKeyedStore<DailySeries>(0);

  async function refreshLatest(currency: CurrencyCode): Promise<void> {
    for (const provider of providers.rates) {
      try {
        const rate = await provider.latest(currency, HOME_CURRENCY);
        // A daily rate must not replace a newer live one.
        if (rate.time >= (latest.get(currency)?.time ?? 0)) latest.set(currency, rate);
        return;
      } catch {
        // Try the next source.
      }
    }
  }

  async function refreshHistory(currency: CurrencyCode): Promise<void> {
    const id = `rate:${currency}`;
    const today = localDate(now());
    const stored = await cache.getSeries(id);
    if (stored) history.set(currency, stored.series);
    if (stored?.checkedOn === today) return;
    try {
      const series = await providers.rateHistory.daily(currency, HOME_CURRENCY, subtractMonths(today, YEARS_KEPT * 12));
      history.set(currency, series);
      await cache.putSeries(id, { series, checkedOn: today });
    } catch {
      // The stored rates still serve. The next refresh tries again.
    }
  }

  return {
    latest,
    history,
    rateOf(currency) {
      if (currency === HOME_CURRENCY) return 1;
      return latest.get(currency)?.rate ?? history.get(currency)?.closes.at(-1)?.close ?? null;
    },
    rateOn(currency, date) {
      if (currency === HOME_CURRENCY) return 1;
      const series = history.get(currency);
      return series ? closeOn(series, date) : null;
    },
    async refresh(currencies) {
      const foreign = currencies.filter((currency) => currency !== HOME_CURRENCY);
      await Promise.all(foreign.flatMap((currency) => [refreshLatest(currency), refreshHistory(currency)]));
    },
  };
}
