import {
  convertSeries, HOME_CURRENCY, localDate, typedQuote, type CurrencyCode, type DailySeries, type Instrument,
  type MarketView, type Portfolio, type PricePoint, type Quote, type TypedPrice,
} from '../domain';
import type { ProviderFailure, ProviderSet, SymbolSearch } from '../providers';
import type { HistoryCache, SettingsStore } from '../storage';
import { createExchangeRates, type ExchangeRates } from './exchangeRates';
import { createLiveQuotes, type Connection } from './liveQuotes';
import { createPriceHistory } from './priceHistory';
import { createPriceSamples } from './priceSamples';
import { createKeyedStore, type KeyedStore, type Store } from './store';

/** How often screens are told about new prices. Fast enough to feel live, slow enough to save the battery. */
const SCREEN_GAP = 250;
const RATE_REFRESH = 5 * 60_000;
const SAVE_GAP = 60_000;

/** Everything about prices: live quotes, exchange rates and history. The only way screens get a price. */
export interface MarketData {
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
  /** Loads what is stored on the device. Call once, before `start`. */
  open(portfolio: Portfolio): Promise<void>;
  /** Call whenever the user's data changes. */
  setPortfolio(portfolio: Portfolio): void;
  /** Starts live prices. */
  start(): void;
  /** Stops all price traffic, for when the app is hidden. */
  stop(): Promise<void>;
  samplesOf(instrumentId: string): readonly PricePoint[];
  /** Prices a few minutes apart, in the instrument's own currency. `freshFor` is how old a stored answer may be. */
  intraday(instrument: Instrument, days: 1 | 5, freshFor?: number): Promise<PricePoint[]>;
}

export function createMarketData(providers: ProviderSet, cache: HistoryCache, settings: SettingsStore): MarketData {
  const quotes = createKeyedStore<Quote>(SCREEN_GAP);
  const live = createLiveQuotes(providers, quotes);
  const rates = createExchangeRates(providers, cache);
  const history = createPriceHistory(providers.history, cache);
  const samples = createPriceSamples(cache);

  let instruments: Instrument[] = [];
  let typedPrices: Record<string, TypedPrice> = {};
  let timers: ReturnType<typeof setInterval>[] = [];

  quotes.subscribeAll(() => {
    for (const { id, kind } of instruments) {
      const quote = kind === 'currency' ? undefined : quotes.get(id);
      if (quote) samples.record(id, quote);
    }
  });
  rates.latest.subscribeAll(quoteCurrencies);
  rates.history.subscribeAll(quoteCurrencies);

  /** Exchange rates on the watchlist are worked out from the rates already in use. */
  function quoteCurrencies(): void {
    for (const { id, kind, currency } of instruments) {
      const latest = rates.latest.get(currency);
      if (kind !== 'currency' || !latest) continue;
      const today = localDate(latest.time);
      const before = rates.history.get(currency)?.closes.findLast((entry) => entry.date < today);
      quotes.set(id, {
        price: 1 / latest.rate,
        time: latest.time,
        previousClose: before ? 1 / before.close : null,
        delivery: 'live',
        extended: null,
      });
    }
  }

  const currenciesInUse = (): CurrencyCode[] => [
    ...new Set<CurrencyCode>([...instruments.map((instrument) => instrument.currency), ...(needsUsd() ? (['USD'] as const) : [])]),
  ];
  /** Coin history is downloaded in US dollars. */
  const needsUsd = () => instruments.some((instrument) => instrument.kind === 'crypto');

  function adopt(portfolio: Portfolio): void {
    const before = new Set(currenciesInUse());
    instruments = Object.values(portfolio.instruments);
    typedPrices = portfolio.typedPrices;
    live.setInstruments(stillFollowed(portfolio));
    history.request(instruments);
    if (timers.length > 0 && currenciesInUse().some((currency) => !before.has(currency))) void rates.refresh(currenciesInUse());
    quoteCurrencies();
  }

  // Converting years of closes is slow, so keep the result until the prices or rates change.
  const converted = new Map<string, { from: DailySeries; rates: DailySeries | undefined; to: DailySeries }>();

  function historyOf(id: string): DailySeries | null {
    const instrument = instruments.find((candidate) => candidate.id === id);
    if (instrument?.kind === 'currency') return invert(rates.history.get(instrument.currency));
    const series = history.series.get(id);
    if (!instrument || !series) return null;
    const known = converted.get(id);
    const rateSeries = rates.history.get(series.currency);
    if (known?.from === series && known.rates === rateSeries) return known.to;
    const to = convertSeries(series, instrument.currency, (date) => crossRate(series.currency, instrument.currency, (c) => rates.rateOn(c, date)));
    converted.set(id, { from: series, rates: rateSeries, to });
    return to;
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
    view: {
      quoteOf(id) {
        const typed = typedPrices[id];
        return quotes.get(id) ?? (typed ? typedQuote(typed) : undefined);
      },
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
      adopt(portfolio);
    },
    setPortfolio: adopt,
    start() {
      if (timers.length > 0) return;
      live.start();
      void rates.refresh(currenciesInUse());
      history.request(instruments);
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
    samplesOf: samples.of,
    async intraday(instrument, days, freshFor) {
      const { currency, points } = await history.intraday(instrument, days, freshFor);
      const rate = crossRate(currency, instrument.currency, rates.rateOf);
      return rate === null ? [] : points.map((point) => ({ time: point.time, price: point.price * rate }));
    },
  };
}

/** Leaves out stocks that are fully sold and not watched, so no provider hears about them. */
function stillFollowed(portfolio: Portfolio): Instrument[] {
  const units = new Map<string, number>();
  for (const { instrumentId, side, units: count } of portfolio.trades) {
    units.set(instrumentId, (units.get(instrumentId) ?? 0) + (side === 'sell' ? -count : count));
  }
  return Object.values(portfolio.instruments).filter(
    ({ id }) => portfolio.watchlist.includes(id) || (units.get(id) ?? 0) > 1e-9,
  );
}

function crossRate(from: CurrencyCode, to: CurrencyCode, toHome: (currency: CurrencyCode) => number | null): number | null {
  const a = toHome(from);
  const b = toHome(to);
  return a === null || b === null ? null : a / b;
}

function invert(series: DailySeries | undefined): DailySeries | null {
  return series ? { currency: HOME_CURRENCY, closes: series.closes.map(({ date, close }) => ({ date, close: 1 / close })) } : null;
}
