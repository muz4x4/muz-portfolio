import { addDays, localDate, mergeSeries, seriesDisagree, type DailySeries, type Instrument, type IntradaySpan, type PricePoint, type Timestamp } from '../domain';
import { ProviderError, type HistoryProvider, type ProviderFailure } from '../providers';
import type { HistoryCache } from '../storage';
import { createKeyedStore, createStore, type KeyedStore, type Store } from './store';

/** Days downloaded again each time, to correct late changes and to notice a share split. */
const OVERLAP_DAYS = 4;
const INTRADAY_FRESH_FOR = 5 * 60_000;

export interface PriceHistory {
  series: KeyedStore<DailySeries>;
  /** Shows stored closes at once, then downloads whatever is missing. Safe to call often. */
  request(instruments: readonly Instrument[]): void;
  /** Prices a few minutes apart, in the instrument's currency for stocks and as downloaded for coins. */
  intraday(instrument: Instrument, span: IntradaySpan, freshFor?: number): Promise<{ currency: DailySeries['currency']; points: PricePoint[] }>;
  problem: Store<ProviderFailure | null>;
}

export function createPriceHistory(
  provider: HistoryProvider | null,
  cache: HistoryCache,
  now: () => Timestamp = Date.now,
): PriceHistory {
  const series = createKeyedStore<DailySeries>(100);
  const problem = createStore<ProviderFailure | null>(null);
  /** Being loaded, already loaded today, or not offered by the provider. */
  const settledToday = new Map<string, string>();
  const intradayCache = new Map<string, { at: Timestamp; result: ReturnType<PriceHistory['intraday']> }>();

  async function load(instrument: Instrument, today: string): Promise<void> {
    const stored = await cache.getSeries(instrument.id);
    if (stored) series.set(instrument.id, stored.series);
    if (!provider || stored?.checkedOn === today) return;
    try {
      const fresh = await download(provider, instrument, stored?.series ?? null);
      if (fresh.closes.length === 0) return;
      series.set(instrument.id, fresh);
      await cache.putSeries(instrument.id, { series: fresh, checkedOn: today });
      problem.set(null);
    } catch (error) {
      if (!(error instanceof ProviderError)) throw error;
      if (error.reason === 'not-covered') return;
      problem.set(error.reason);
      settledToday.delete(instrument.id);
    }
  }

  return {
    series,
    problem,
    request(instruments) {
      const today = localDate(now());
      for (const instrument of instruments) {
        if (instrument.kind === 'currency' || instrument.priceSource === 'typed') continue;
        if (settledToday.get(instrument.id) === today) continue;
        settledToday.set(instrument.id, today);
        void load(instrument, today);
      }
    },
    intraday(instrument, span, freshFor = INTRADAY_FRESH_FOR) {
      if (!provider || instrument.priceSource === 'typed') return Promise.resolve({ currency: instrument.currency, points: [] });
      const id = `${instrument.id} ${span}`;
      const known = intradayCache.get(id);
      if (known && now() - known.at < freshFor) return known.result;
      const download = provider.intraday(instrument, span);
      const result = download.catch(async (error: unknown) => {
        intradayCache.delete(id);
        const stored = await cache.getIntraday(instrument.id, span);
        if (stored) return stored;
        throw error;
      });
      intradayCache.set(id, { at: now(), result });
      // Failing to store it only means there is less to show offline.
      download.then((fresh) => cache.putIntraday(instrument.id, span, fresh)).catch(() => undefined);
      return result;
    },
  };
}

async function download(provider: HistoryProvider, instrument: Instrument, stored: DailySeries | null): Promise<DailySeries> {
  const last = stored?.closes.at(-1)?.date;
  // Closes saved before the app kept volumes are downloaded once more, to add them.
  const hasVolumes = stored?.closes.some(({ volume }) => volume !== undefined);
  if (!stored || !last || !hasVolumes) return provider.daily(instrument, null);
  const fresh = await provider.daily(instrument, addDays(last, -OVERLAP_DAYS));
  return seriesDisagree(stored, fresh) ? provider.daily(instrument, null) : mergeSeries(stored, fresh);
}
