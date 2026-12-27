import { createCoinbaseQuotes } from './coinbase';
import { createDemoMarket } from './demoMarket';
import { createFinnhubQuotes, createFinnhubSearch } from './finnhub';
import { createFrankfurter } from './frankfurter';
import { createKrakenQuotes } from './kraken';
import type { HistoryProvider, QuoteProviderFactory, RateHistoryProvider, RateProvider, SymbolSearch } from './provider';
import { createTwelveData } from './twelveData';

/** Which provider supplies each kind of data. To swap one, change it here and nowhere else. */
export interface ProviderSet {
  /** First choice first. A later one is used while an earlier one is down or lacks the coin. */
  cryptoQuotes: QuoteProviderFactory[];
  stockQuotes: QuoteProviderFactory[];
  history: HistoryProvider | null;
  rates: RateProvider[];
  rateHistory: RateHistoryProvider;
  search: SymbolSearch | null;
}

export interface ProviderKeys {
  finnhub: string | null;
  twelveData: string | null;
}

export function realProviders({ finnhub, twelveData }: ProviderKeys): ProviderSet {
  const twelve = twelveData ? createTwelveData(twelveData) : null;
  const frankfurter = createFrankfurter();
  return {
    cryptoQuotes: [createKrakenQuotes, createCoinbaseQuotes],
    stockQuotes: finnhub ? [createFinnhubQuotes(finnhub)] : [],
    history: twelve,
    rates: twelve ? [twelve, frankfurter] : [frankfurter],
    rateHistory: frankfurter,
    search: finnhub ? createFinnhubSearch(finnhub) : null,
  };
}

export function demoProviders(): ProviderSet {
  const market = createDemoMarket();
  return {
    cryptoQuotes: [market.quotes],
    stockQuotes: [market.quotes],
    history: market.history,
    rates: [market.rates],
    rateHistory: market.rates,
    search: market.search,
  };
}

