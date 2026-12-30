import { addDays, isIndicator, lastRegularMoment, localDate, mergeSeries, seriesDisagree, type DailySeries, type Instrument, type IntradaySpan, type Timestamp } from '../domain';
import { ProviderError, raise, type HistoryProvider, type ProviderFailure, type Turn, type Urgency } from '../providers';
import type { HistoryCache, SavedIntraday } from '../storage';
import { createKeyedStore, createStore, type KeyedStore, type Store } from './store';

/** Days downloaded again each time, to correct late changes and to notice a share split. */
const OVERLAP_DAYS = 4;
const A_MINUTE = 61_000;
const INTRADAY_FRESH_FOR = 5 * 60_000;
/** How long after the close the provider may still be adding the last prices. */
const LATE_PRICES = 15 * 60_000;
/** How long to believe that the provider has no prices for something. */
const LACKING_FOR = 30 * 60_000;

export interface PriceHistory {
  series: KeyedStore<DailySeries>;
  /** Shows stored closes at once, then downloads whatever is missing. Safe to call often. */
  request(instruments: readonly Instrument[]): void;
  /** Prices within the day already on this device, however old. In the instrument's currency for stocks, and as downloaded for coins. */
  savedIntraday(instrument: Instrument, span: IntradaySpan): Promise<SavedIntraday | undefined>;
  /** The same, downloaded again if they are out of date. Gives the saved ones if that fails. Ask for one of many with `next`. */
  intraday(instrument: Instrument, span: IntradaySpan, freshFor?: number, urgency?: Urgency): Promise<SavedIntraday>;
  /** Whether downloading again could add nothing much. A stock's prices stay fresh while its market is closed. */
  isFresh(instrument: Instrument, saved: SavedIntraday, freshFor?: number): boolean;
  /** Downloads whatever is out of date behind the scenes, so that graphs open at once. */
  fetchAhead(instruments: readonly Instrument[], freshFor: number): Promise<void>;
  problem: Store<ProviderFailure | null>;
}

export function createPriceHistory(
  provider: HistoryProvider | null,
  cache: HistoryCache,
  now: () => Timestamp = Date.now,
  /** Indicators have a source of their own, with daily levels only. */
  indicatorProvider: HistoryProvider | null = null,
): PriceHistory {
  const series = createKeyedStore<DailySeries>(100);
  const problem = createStore<ProviderFailure | null>(null);
  /** Being loaded, already loaded today, or not offered by the provider. */
  const settledToday = new Map<string, string>();
  const downloading = new Map<string, { turn: Turn; result: Promise<SavedIntraday> }>();
  /** What storage holds, read once. */
  const inMemory = new Map<string, Promise<SavedIntraday | undefined>>();
  /** Daily prices wait for this, because the graphs people open first are 1D and 5D. */
  let ahead: Promise<void> = Promise.resolve();

  function saved(instrument: Instrument, span: IntradaySpan): Promise<SavedIntraday | undefined> {
    const id = `${instrument.id} ${span}`;
    const known = inMemory.get(id) ?? cache.getIntraday(instrument.id, span).catch(() => undefined);
    inMemory.set(id, known);
    return known;
  }

  function isFresh({ kind }: Instrument, { savedAt, points }: SavedIntraday, freshFor = INTRADAY_FRESH_FOR): boolean {
    // A clock that was wrong when it was saved proves nothing.
    if (savedAt === undefined || savedAt > now()) return false;
    if (points.length === 0) return now() - savedAt < LACKING_FOR;
    return now() - savedAt < freshFor || (kind === 'stock' && savedAt >= lastRegularMoment(now()) + LATE_PRICES);
  }

  /** Whoever asks while a download is under way shares it, and moves it forward if they need it sooner. */
  function fetchOnce(from: HistoryProvider, instrument: Instrument, span: IntradaySpan, urgency: Urgency): Promise<SavedIntraday> {
    const id = `${instrument.id} ${span}`;
    const known = downloading.get(id);
    if (known) {
      raise(known.turn, urgency);
      return known.result;
    }
    const turn: Turn = { urgency };
    const result = downloadIntraday(from, instrument, span, turn).finally(() => downloading.delete(id));
    downloading.set(id, { turn, result });
    return result;
  }

  async function downloadIntraday(from: HistoryProvider, instrument: Instrument, span: IntradaySpan, turn: Turn): Promise<SavedIntraday> {
    const { currency, points } = await from.intraday(instrument, span, turn).catch((error: unknown) => {
      if (error instanceof ProviderError && error.reason === 'not-covered') return { currency: instrument.currency, points: [] };
      throw error;
    });
    const known = await saved(instrument, span);
    // Having no prices is worth remembering too, but must never wipe out prices already here.
    if (points.length === 0 && known && known.points.length > 0) return known;
    const fresh = { currency, points, savedAt: now() };
    inMemory.set(`${instrument.id} ${span}`, Promise.resolve(fresh));
    // Failing to store it only means there is less to show next time.
    void cache.putIntraday(instrument.id, span, fresh).catch(() => undefined);
    return fresh;
  }

  /** One at a time, so that a graph on the screen never waits behind them all. */
  async function fetchInTurn(instruments: readonly Instrument[], freshFor: number): Promise<void> {
    if (!provider) return;
    let hasWaited = false;
    for (const instrument of instruments) {
      if (instrument.kind === 'currency' || instrument.priceSource === 'typed' || isIndicator(instrument)) continue;
      const known = await saved(instrument, 5);
      if (known && isFresh(instrument, known, freshFor)) continue;
      const failure = await tryToFetch(provider, instrument);
      if (failure === 'too-many-requests' && !hasWaited) {
        // Another device on the same key, or the app a moment ago, used up this minute.
        hasWaited = true;
        await new Promise((resolve) => setTimeout(resolve, A_MINUTE));
        if ((await tryToFetch(provider, instrument)) !== null) return;
      } else if (failure !== null) return;
    }
  }

  async function tryToFetch(from: HistoryProvider, instrument: Instrument): Promise<ProviderFailure | null> {
    try {
      await fetchOnce(from, instrument, 5, 'last');
      return null;
    } catch (error) {
      return error instanceof ProviderError ? error.reason : 'unreachable';
    }
  }

  async function load(instrument: Instrument, today: string): Promise<void> {
    const stored = await cache.getSeries(instrument.id);
    if (stored) series.set(instrument.id, stored.series);
    const source = isIndicator(instrument) ? indicatorProvider : provider;
    if (!source || stored?.checkedOn === today) return;
    await ahead;
    try {
      const fresh = await download(source, instrument, stored?.series ?? null);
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
    savedIntraday: saved,
    isFresh,
    async intraday(instrument, span, freshFor = INTRADAY_FRESH_FOR, urgency = 'now') {
      const known = await saved(instrument, span);
      if (!provider || instrument.priceSource === 'typed') return known ?? { currency: instrument.currency, points: [], savedAt: now() };
      if (known && isFresh(instrument, known, freshFor)) return known;
      try {
        return await fetchOnce(provider, instrument, span, urgency);
      } catch (error) {
        if (known) return known;
        throw error;
      }
    },
    fetchAhead(instruments, freshFor) {
      if (!provider) return Promise.resolve();
      const run = ahead.then(() => fetchInTurn(instruments, freshFor));
      ahead = run;
      return run;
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
