import {
  convertSeries, crossRate, heldLately, localDate, isStockInHome, pairPrice, pricedFrom, restateCloses, restatePoints, restateQuote, splitsOf, typedQuote,
  type CurrencyCode, type DailySeries, type Instrument, type IntradaySpan, type MarketView, type Portfolio, type PricePoint, type Quote, type StockSplit, type Timestamp,
} from '../domain';
import type { ProviderFailure, ProviderSet, SymbolSearch, Urgency } from '../providers';
import type { HistoryCache, SavedIntraday, SettingsStore } from '../storage';
import { createExchangeRates, type ExchangeRates } from './exchangeRates';
import { createLiveQuotes, type Connection, type LiveQuotes } from './liveQuotes';
import { createPlanCheck, type PlanCheck } from './planCheck';
import { createPriceHistory } from './priceHistory';
import { createPriceSamples } from './priceSamples';
import { convertQuote, pairHistory, stillFollowed } from './pricedInstruments';
import { createKeyedStore, type KeyedStore, type Store } from './store';

/** How often screens are told about new prices. Fast enough to feel live, slow enough to save the battery. */
const SCREEN_GAP = 250;
const RATE_REFRESH = 5 * 60_000;
const SAVE_GAP = 60_000;

/**
 * Everything about prices: live quotes, exchange rates and history. The only way screens get a price.
 * All but `quotes`, `history` and `IntradayPrices` are in today's units, whatever splits there have been.
 */
export interface MarketData {
  /** Just as the feeds gave them. Follow this for changes, and read the price from `view`. */
  quotes: KeyedStore<Quote>;
  rates: ExchangeRates;
  history: KeyedStore<DailySeries>;
  view: MarketView;
  connection: Store<Connection>;
  isStockKeyRefused: Store<boolean>;
  historyProblem: Store<ProviderFailure | null>;
  search: SymbolSearch | null;
  hasStockFeed: boolean;
  hasHistory: boolean;
  hasIndicatorFeed: boolean;
  indicatorProblems: LiveQuotes['indicatorProblems'];
  /** Null in the demo, and without a key. */
  planCheck: PlanCheck | null;
  /** Loads what is stored on the device. Call once, before `start`. */
  open(portfolio: Portfolio): Promise<void>;
  /** Call whenever the user's data changes. */
  setPortfolio(portfolio: Portfolio): void;
  /** Follows the instrument on the screen while it is open, even one that was sold and isn't watched. */
  setOpen(instrumentId: string | null): void;
  /** Starts live prices. */
  start(): void;
  /** Stops all price traffic, for when the app is hidden. */
  stop(): Promise<void>;
  /** Prices seen live, five minutes apart, for a few days. */
  samplesOf(instrumentId: string): readonly PricePoint[];
  /** The same, seconds apart, for the last few hours and only since the app opened. */
  recentOf(instrumentId: string): readonly PricePoint[];
  /** Prices within the day already on this device, however old. Null if there are none. */
  savedIntraday(instrument: Instrument, span: IntradaySpan, freshFor?: number): Promise<IntradayPrices | null>;
  /** The same, downloaded again if they are older than `freshFor` and could have changed. One of many should ask as `next`, to leave room for a stock's own chart. */
  intraday(instrument: Instrument, span: IntradaySpan, freshFor?: number, urgency?: Urgency): Promise<IntradayPrices>;
  /** The same prices in the instrument's own currency and today's units. Ask again when the rate or the splits change, or the line won't meet the live price. */
  inOwnCurrency(instrument: Instrument, prices: IntradayPrices): readonly PricePoint[];
}

/** Prices within the day, just as they were downloaded: in that currency, and the units of that day. */
export interface IntradayPrices {
  currency: CurrencyCode;
  points: PricePoint[];
  /** When they were downloaded. Null if an older version didn't note it. */
  savedAt: Timestamp | null;
  isFresh: boolean;
}

/** A total takes one download for each stock, so it is refreshed less often than one stock's own chart. */
export const TOTAL_FRESH_FOR = 30 * 60_000;

export function createMarketData(providers: ProviderSet, cache: HistoryCache, settings: SettingsStore): MarketData {
  const quotes = createKeyedStore<Quote>(SCREEN_GAP);
  const live = createLiveQuotes(providers, quotes);
  const rates = createExchangeRates(providers, cache);
  const history = createPriceHistory(providers.history, cache, Date.now, providers.indicatorHistory);
  const samples = createPriceSamples(cache);

  let instruments: Instrument[] = [];
  let held: Portfolio | null = null;
  let openId: string | null = null;
  let timers: ReturnType<typeof setInterval>[] = [];

  quotes.subscribeAll(() => {
    for (const { id, kind } of instruments) {
      const quote = kind === 'currency' ? undefined : quotes.get(id);
      if (quote) samples.record(id, quote);
    }
  });
  quotes.subscribeAll(quoteStocksInHome);
  rates.latest.subscribeAll(quoteStocksInHome);
  rates.latest.subscribeAll(quoteCurrencies);
  rates.history.subscribeAll(quoteCurrencies);

  const splitsById = new Map<string, StockSplit[]>();
  /** The splits of the stock that prices this item, oldest first. The same list until the user's data changes. */
  function splitsFor(id: string): StockSplit[] {
    const known = splitsById.get(id);
    if (known) return known;
    const instrument = instruments.find((candidate) => candidate.id === id);
    const own = splitsOf(held?.splits ?? [], instrument ? pricedFrom(instrument).id : id);
    splitsById.set(id, own);
    return own;
  }

  /** Screens compare quotes to see whether anything changed, so each is restated only once. */
  const restatedQuotes = new WeakMap<Quote, { splits: StockSplit[]; quote: Quote }>();

  function quoteOf(id: string): Quote | undefined {
    const typed = held?.typedPrices[id];
    const quote = quotes.get(id) ?? (typed ? typedQuote(typed) : undefined);
    const splits = splitsFor(id);
    if (!quote || splits.length === 0) return quote;
    const known = restatedQuotes.get(quote);
    if (known?.splits === splits) return known.quote;
    const restated = restateQuote(quote, splits);
    restatedQuotes.set(quote, { splits, quote: restated });
    return restated;
  }

  function pointsInUnitsNow(id: string, points: readonly PricePoint[]): readonly PricePoint[] {
    const splits = splitsFor(id);
    return splits.length === 0 ? points : restatePoints(points, splits, quoteOf(id)?.price ?? null);
  }

  /** What each converted price was last worked out from, so nothing is told twice. */
  const convertedFrom = new Map<string, { quote: Quote; rate: number }>();

  /** A stock followed in the home currency has no feed. Its price is the stock's own, at today's rate. */
  function quoteStocksInHome(): void {
    for (const instrument of instruments.filter(isStockInHome)) {
      const source = pricedFrom(instrument);
      const quote = quotes.get(source.id);
      const rate = rates.rateOf(source.currency);
      const last = convertedFrom.get(instrument.id);
      if (!quote || rate === null || (last?.quote === quote && last.rate === rate)) continue;
      convertedFrom.set(instrument.id, { quote, rate });
      quotes.set(instrument.id, convertQuote(quote, rate));
    }
  }

  /** Exchange rates on the watchlist are worked out from the rates already in use. */
  function quoteCurrencies(): void {
    for (const instrument of instruments) {
      const { id, kind, currency } = instrument;
      const latest = rates.latest.get(currency);
      if (kind !== 'currency' || !latest) continue;
      const today = localDate(latest.time);
      const before = rates.history.get(currency)?.closes.findLast((entry) => entry.date < today);
      quotes.set(id, {
        price: pairPrice(instrument, latest.rate),
        time: latest.time,
        previousClose: before ? pairPrice(instrument, before.close) : null,
        delivery: 'live',
        extended: null,
      });
    }
  }

  const currenciesInUse = (): CurrencyCode[] => [
    ...new Set<CurrencyCode>([...instruments.map((instrument) => pricedFrom(instrument).currency), ...(needsUsd() ? (['USD'] as const) : [])]),
  ];
  /** Coin history is downloaded in US dollars. */
  const needsUsd = () => instruments.some((instrument) => instrument.kind === 'crypto');

  function adopt(portfolio: Portfolio): void {
    const before = new Set(currenciesInUse());
    instruments = Object.values(portfolio.instruments);
    held = portfolio;
    splitsById.clear();
    live.setInstruments(stillFollowed(portfolio, openId));
    history.request(instruments.map(pricedFrom));
    if (timers.length > 0 && currenciesInUse().some((currency) => !before.has(currency))) void rates.refresh(currenciesInUse());
    quoteCurrencies();
    quoteStocksInHome();
  }

  // Converting years of closes is slow, so keep the result until the prices or rates change.
  const converted = new Map<string, { from: DailySeries; rates: DailySeries | undefined; to: DailySeries }>();

  const restatedSeries = new Map<string, { from: DailySeries; splits: StockSplit[]; to: DailySeries }>();

  function historyOf(id: string): DailySeries | null {
    const series = downloadedHistory(id);
    const splits = splitsFor(id);
    const newest = splits.at(-1);
    if (!series || !newest) return series;
    const known = restatedSeries.get(id);
    if (known?.from === series && known.splits === splits) return known.to;
    const to = { ...series, closes: [...restateCloses(series.closes, splits, quoteOf(id)?.price ?? null)] };
    // Until a close from after the split arrives, the answer rests on the price now.
    if ((series.closes.at(-1)?.date ?? '') >= newest.date) restatedSeries.set(id, { from: series, splits, to });
    return to;
  }

  function downloadedHistory(id: string): DailySeries | null {
    const instrument = instruments.find((candidate) => candidate.id === id);
    if (instrument?.kind === 'currency') return pairHistory(instrument, rates.history.get(instrument.currency));
    const series = instrument && history.series.get(pricedFrom(instrument).id);
    if (!series) return null;
    const known = converted.get(id);
    const rateSeries = rates.history.get(series.currency);
    if (known?.from === series && known.rates === rateSeries) return known.to;
    const to = convertSeries(series, instrument.currency, (date) => crossRate(series.currency, instrument.currency, (c) => rates.rateOn(c, date)));
    converted.set(id, { from: series, rates: rateSeries, to });
    return to;
  }

  /** What is held comes first, because the total needs all of it. */
  function fetchAhead(portfolio: Portfolio): void {
    const wanted = [...heldLately(portfolio, Date.now()), ...stillFollowed(portfolio, null)].map(pricedFrom);
    void history.fetchAhead([...new Map(wanted.map((instrument) => [instrument.id, instrument])).values()], TOTAL_FRESH_FOR);
  }

  function withAge(instrument: Instrument, saved: SavedIntraday, freshFor: number | undefined): IntradayPrices {
    return { ...saved, savedAt: saved.savedAt ?? null, isFresh: history.isFresh(pricedFrom(instrument), saved, freshFor) };
  }

  async function saveLatest(): Promise<void> {
    await Promise.all([
      settings.set('lastQuotes', quotes.entries()),
      settings.set('lastRates', rates.latest.entries()),
      samples.save(),
    ]);
  }

  return {
    quotes,
    rates,
    history: history.series,
    connection: live.connection,
    isStockKeyRefused: live.isKeyRefused,
    historyProblem: history.problem,
    search: providers.search,
    hasStockFeed: providers.stockQuotes.length > 0,
    hasHistory: providers.history !== null,
    hasIndicatorFeed: providers.indicatorHistory !== null,
    indicatorProblems: live.indicatorProblems,
    planCheck: providers.indicatorCheck && createPlanCheck(providers.indicatorCheck),
    view: {
      quoteOf,
      rateOf: rates.rateOf,
      rateOn: rates.rateOn,
      historyOf,
    },
    async open(portfolio) {
      for (const [id, quote] of (await settings.get('lastQuotes')) ?? []) {
        if (id in portfolio.instruments) quotes.set(id, quote);
      }
      for (const [currency, latest] of (await settings.get('lastRates')) ?? []) rates.latest.set(currency, latest);
      await samples.load(Object.keys(portfolio.instruments));
      // Before the daily prices, which `adopt` asks for.
      fetchAhead(portfolio);
      adopt(portfolio);
    },
    setPortfolio: adopt,
    setOpen(id) {
      if (id === openId) return;
      openId = id;
      if (held) live.setInstruments(stillFollowed(held, openId));
    },
    start() {
      if (timers.length > 0) return;
      live.start();
      void rates.refresh(currenciesInUse());
      if (held) fetchAhead(held);
      history.request(instruments.map(pricedFrom));
      timers = [
        setInterval(() => void rates.refresh(currenciesInUse()), RATE_REFRESH),
        setInterval(() => void saveLatest(), SAVE_GAP),
      ];
    },
    async stop() {
      timers.forEach(clearInterval);
      timers = [];
      live.stop();
      await saveLatest();
    },
    samplesOf: (id) => pointsInUnitsNow(id, samples.of(id)),
    recentOf: (id) => pointsInUnitsNow(id, samples.recent(id)),
    async savedIntraday(instrument, span, freshFor) {
      const saved = await history.savedIntraday(pricedFrom(instrument), span);
      return saved ? withAge(instrument, saved, freshFor) : null;
    },
    async intraday(instrument, span, freshFor, urgency) {
      return withAge(instrument, await history.intraday(pricedFrom(instrument), span, freshFor, urgency), freshFor);
    },
    inOwnCurrency(instrument, { currency, points }) {
      const rate = crossRate(currency, instrument.currency, rates.rateOf);
      if (rate === null) return [];
      return pointsInUnitsNow(instrument.id, rate === 1 ? points : points.map((point) => ({ ...point, price: point.price * rate })));
    },
  };
}
