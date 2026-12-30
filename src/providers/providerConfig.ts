import { isGold, type Instrument } from '../domain';
import { createCoinbaseQuotes, createGoldHistory } from './coinbase';
import { createDemoMarket } from './demoMarket';
import { createFinnhubQuotes, createFinnhubSearch } from './finnhub';
import { createFrankfurter } from './frankfurter';
import { createKrakenQuotes } from './kraken';
import { krakenIntraday } from './krakenIntraday';
import { createIndexCheck, createIndexHistory, createIndexQuotes } from './modelingPrep';
import type { HistoryProvider, IndicatorCheck, QuoteProviderFactory, RateHistoryProvider, RateProvider, SymbolSearch } from './provider';
import { createTwelveData } from './twelveData';

/** Which provider supplies each kind of data. To swap one, change it here and nowhere else. */
export interface ProviderSet {
  /** First choice first. A later one is used while an earlier one is down or lacks the coin. */
  cryptoQuotes: QuoteProviderFactory[];
  stockQuotes: QuoteProviderFactory[];
  indicatorQuotes: QuoteProviderFactory[];
  history: HistoryProvider | null;
  /** Daily levels only. */
  indicatorHistory: HistoryProvider | null;
  indicatorCheck: IndicatorCheck | null;
  rates: RateProvider[];
  rateHistory: RateHistoryProvider;
  search: SymbolSearch | null;
}

export interface ProviderKeys {
  finnhub: string | null;
  twelveData: string | null;
  modelingPrep: string | null;
}

export function realProviders({ finnhub, twelveData, modelingPrep }: ProviderKeys): ProviderSet {
  const twelve = twelveData ? createTwelveData(twelveData) : null;
  const frankfurter = createFrankfurter();
  return {
    cryptoQuotes: [createKrakenQuotes, createCoinbaseQuotes],
    stockQuotes: finnhub ? [createFinnhubQuotes(finnhub)] : [],
    indicatorQuotes: modelingPrep ? [createIndexQuotes(modelingPrep)] : [],
    indicatorHistory: modelingPrep ? createIndexHistory(modelingPrep) : null,
    indicatorCheck: modelingPrep ? createIndexCheck(modelingPrep) : null,
    history: twelve && withGold(withCoins(twelve)),
    rates: twelve ? [twelve, frankfurter] : [frankfurter],
    rateHistory: frankfurter,
    search: finnhub ? createFinnhubSearch(finnhub) : null,
  };
}

/** Coins within the day come from Kraken, which needs no key, so they use up none of Twelve Data's few requests. */
function withCoins(others: HistoryProvider): HistoryProvider {
  return {
    daily: others.daily,
    intraday: (instrument, span, turn) =>
      instrument.kind === 'crypto' ? krakenIntraday(instrument, span).catch(() => others.intraday(instrument, span, turn)) : others.intraday(instrument, span, turn),
  };
}

function withGold(others: HistoryProvider): HistoryProvider {
  const gold = createGoldHistory();
  const sourceOf = (instrument: Instrument) => (isGold(instrument) ? gold : others);
  return {
    daily: (instrument, from) => sourceOf(instrument).daily(instrument, from),
    intraday: (instrument, span, turn) => sourceOf(instrument).intraday(instrument, span, turn),
  };
}

export function demoProviders(): ProviderSet {
  const market = createDemoMarket();
  return {
    cryptoQuotes: [market.quotes],
    stockQuotes: [market.quotes],
    indicatorQuotes: [market.quotes],
    history: market.history,
    indicatorHistory: market.history,
    indicatorCheck: null,
    rates: [market.rates],
    rateHistory: market.rates,
    search: market.search,
  };
}

