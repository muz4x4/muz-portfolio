import { createInstrument, HOME_CURRENCY, instrumentId, KNOWN_INSTRUMENTS, type Instrument, type Portfolio } from '../domain';
import type { FileTrade } from './importedRecords';
import { currencyOf } from './yahooFile';

/** Large US companies and funds, so most people have little to look up. Names are tidied by `plainName`. */
const WELL_KNOWN: Record<string, string> = {
  'adobe': 'ADBE', 'advanced micro devices': 'AMD', 'alphabet a': 'GOOGL', 'alphabet c': 'GOOG', 'amazon.com': 'AMZN', 'apple': 'AAPL',
  'applied materials': 'AMAT', 'asml': 'ASML', 'bank of america': 'BAC', 'berkshire hathaway b': 'BRK.B', 'boeing': 'BA', 'broadcom': 'AVGO',
  'caterpillar': 'CAT', 'chevron': 'CVX', 'cisco systems': 'CSCO', 'coca-cola': 'KO', 'coinbase global': 'COIN', 'costco wholesale': 'COST',
  'eli lilly': 'LLY', 'exxon mobil': 'XOM', 'ford motor': 'F', 'general electric': 'GE', 'home depot': 'HD', 'ibm': 'IBM', 'intel': 'INTC',
  'invesco qqq trust': 'QQQ', 'ishares bitcoin trust etf': 'IBIT', 'ishares gold trust': 'IAU', 'johnson & johnson': 'JNJ', 'jpmorgan chase': 'JPM',
  'mastercard': 'MA', 'mcdonalds': 'MCD', 'merck': 'MRK', 'meta platforms': 'META', 'micron technology': 'MU', 'microsoft': 'MSFT',
  'microstrategy': 'MSTR', 'netflix': 'NFLX', 'nike': 'NKE', 'nvidia': 'NVDA', 'oracle': 'ORCL', 'palantir technologies': 'PLTR',
  'paypal': 'PYPL', 'pepsico': 'PEP', 'pfizer': 'PFE', 'procter & gamble': 'PG', 'qualcomm': 'QCOM', 'salesforce': 'CRM',
  'spdr gold trust': 'GLD', 'spdr s&p 500 etf trust': 'SPY', 'starbucks': 'SBUX', 'strategy': 'MSTR', 'tesla': 'TSLA', 'tesla motors': 'TSLA',
  'uber technologies': 'UBER', 'unitedhealth': 'UNH', 'vanguard s&p 500 etf': 'VOO', 'visa': 'V', 'walmart': 'WMT', 'walt disney': 'DIS',
};

export interface StockName {
  /** As the file gives it. */
  name: string;
  /** Null when the user must say. */
  suggestion: Instrument | null;
  /** The user has already said so, in an earlier load. */
  isKnown: boolean;
  /** The suggestion is only the broker's own code, which can be old or differ from the ticker in use. */
  isUnsure: boolean;
  /** Every trade is in US$, so a search of US listings could find it. */
  isInUsd: boolean;
  /** Units left at the end of the file, to show which names matter most. */
  unitsLeft: number;
}

export interface TickerHints {
  /** From the broker's activity file. */
  codes: ReadonlyMap<string, string>;
  /** Trades from a Yahoo file chosen at the same time. They carry tickers, and the same units on the same days. */
  yahooTrades: readonly FileTrade[];
}

/** Every stock named in the trades, with the best guess at each. The user checks the guesses before anything is saved. */
export function listStocks(trades: readonly FileTrade[], portfolio: Portfolio, hints: TickerHints): StockName[] {
  const groups = new Map<string, FileTrade[]>();
  for (const trade of trades) groups.set(trade.stock, [...(groups.get(trade.stock) ?? []), trade]);

  return [...groups].map(([name, group]) => {
    const known = portfolio.instruments[portfolio.brokerNames[name] ?? ''];
    const isYahoo = group.every((trade) => trade.id.startsWith('yahoo:'));
    const unitsLeft = group.reduce((units, trade) => units + (trade.side === 'sell' ? -trade.units : trade.units), 0);
    const isInUsd = group.every((trade) => trade.currency === 'USD');
    const about = { name, unitsLeft, isInUsd, isUnsure: false };
    if (known) return { ...about, suggestion: known, isKnown: true };
    if (isYahoo) return { ...about, suggestion: instrumentFromYahoo(name, portfolio), isKnown: true };
    // Every guess below is for a US listing, so it can't fit trades in another currency.
    if (!isInUsd) return { ...about, suggestion: null, isKnown: false };
    const likely = tickerFromYahoo(group, hints.yahooTrades) ?? /\(([A-Z]{1,5})\)/.exec(name)?.[1] ?? WELL_KNOWN[plainName(name)];
    const ticker = likely ?? hints.codes.get(name) ?? null;
    return { ...about, suggestion: ticker === null ? null : usStock(ticker, name, portfolio), isKnown: false, isUnsure: !likely && ticker !== null };
  }).sort((a, b) => Number(b.unitsLeft > 1e-9) - Number(a.unitsLeft > 1e-9) || a.name.localeCompare(b.name));
}

function usStock(ticker: string, name: string, portfolio: Portfolio): Instrument {
  const stock = createInstrument('stock', ticker, name, 'USD');
  return portfolio.instruments[stock.id] ?? stock;
}

/** Yahoo writes a class of share as `DEMO-B`, where the price feeds write `DEMO.B`. */
function tickerForFeeds(symbol: string): string {
  return symbol.replace(/-([A-Z])$/, '.$1');
}

/** Turns any Yahoo symbol the app can price into an instrument. */
export function instrumentFromYahoo(symbol: string, portfolio: Portfolio): Instrument | null {
  const pair = symbol.replace(/=X$/, '');
  // Before 0.6.9 a coin was always held in A$. Trades loaded then must be found again, not added twice.
  const isHeldInHome = (known: Instrument) => portfolio.trades.some(({ instrumentId: id }) => id === instrumentId('crypto', known.symbol));
  const special = KNOWN_INSTRUMENTS.find((known) =>
    known.kind === 'crypto'
      ? symbol === `${known.symbol}-${known.currency}` && (known.currency === HOME_CURRENCY || !isHeldInHome(known))
        || symbol === `${known.symbol}-USD` && known.currency === HOME_CURRENCY && isHeldInHome(known)
      : pair !== symbol && known.symbol.replace('/', '') === pair);
  if (special) return portfolio.instruments[special.id] ?? special;
  const currency = currencyOf(symbol);
  if (currency === null) return null;
  // The price feeds cover US listings only.
  const stock = createInstrument('stock', tickerForFeeds(symbol), '', currency, currency === 'USD' ? 'feed' : 'typed');
  return portfolio.instruments[stock.id] ?? stock;
}

const DAY = 86_400_000;

/** The ticker whose trades fit best, as long as at least one does and no other ticker fits as well. */
function tickerFromYahoo(trades: readonly FileTrade[], yahooTrades: readonly FileTrade[]): string | null {
  const votes = new Map<string, number>();
  for (const trade of trades) {
    const tickers = new Set(yahooTrades
      .filter((other) => currencyOf(other.stock) === 'USD' && other.side === trade.side && other.units === trade.units
        && Math.abs(Date.parse(other.date) - Date.parse(trade.date)) <= DAY && Math.abs(other.priceEach / trade.priceEach - 1) < 0.005)
      .map((other) => other.stock));
    tickers.forEach((ticker) => votes.set(ticker, (votes.get(ticker) ?? 0) + 1));
  }
  const [best, next] = [...votes].sort(([, a], [, b]) => b - a);
  return best && best[1] > (next?.[1] ?? 0) ? tickerForFeeds(best[0]) : null;
}

function plainName(name: string): string {
  return name.toLowerCase()
    .replace(/['’]/g, '')
    .replace(/\s-\s/g, ' ')
    .replace(/\b(?:inc|corp|corporation|company|co|ltd|plc|group|holdings)\b\.?/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
