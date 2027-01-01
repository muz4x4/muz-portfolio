import { cashNow } from './cashRecord';
import { buildPosition, type Position } from './position';
import type { Range } from './range';
import { inUnitsNow } from './splitRecord';
import { isSincePreviousClose } from './tradingDay';
import type { CurrencyCode, DailySeries, Instrument, IsoDate, Portfolio, Quote, Trade } from './types';
import { sumGains, valueHolding, type Gain, type HoldingValue, type TotalGain } from './valuation';

/** Read-only access to prices, however they are stored. */
export interface MarketView {
  quoteOf(instrumentId: string): Quote | undefined;
  /** Home currency per unit of this currency, now and on a past date. */
  rateOf(currency: CurrencyCode): number | null;
  rateOn(currency: CurrencyCode, date: IsoDate): number | null;
  historyOf(instrumentId: string): DailySeries | null;
}

export interface Holding extends HoldingValue {
  instrument: Instrument;
}

export interface PortfolioSummary {
  /** Stocks still held, largest value first. Any without a price come last. */
  holdings: Holding[];
  stocksValue: number;
  cash: number | null;
  total: number;
  gain: TotalGain;
  /** Holdings left out of the total because they have no price. */
  missingPrices: number;
}

export function summarise(portfolio: Portfolio, market: MarketView, range: Range, today: IsoDate): PortfolioSummary {
  const holdings: Holding[] = [];
  const gains: (Gain | null)[] = [];
  let stocksValue = 0;
  let missingPrices = 0;

  for (const [instrumentId, trades] of tradesByInstrument(portfolio)) {
    const instrument = portfolio.instruments[instrumentId];
    if (!instrument) continue;
    const holding = { instrument, ...valueInstrument(instrument, trades, market, range, today) };
    gains.push(holding.gain);
    // A stock sold out during the range still counts in the gain, but not in the list.
    if (holding.position.units === 0) continue;
    holdings.push(holding);
    if (holding.value === null) missingPrices += 1;
    else stocksValue += holding.value;
  }

  holdings.sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || a.instrument.symbol.localeCompare(b.instrument.symbol));
  const cash = cashNow(portfolio)?.balance ?? null;
  return { holdings, stocksValue, cash, total: stocksValue + (cash ?? 0), gain: sumGains(gains), missingPrices };
}

export function valueInstrument(
  instrument: Instrument,
  trades: readonly Trade[],
  market: MarketView,
  range: Range,
  today: IsoDate,
): HoldingValue {
  return valueHolding(
    {
      trades,
      quote: market.quoteOf(instrument.id),
      rate: market.rateOf(instrument.currency),
      history: market.historyOf(instrument.id),
      rateOn: (date) => market.rateOn(instrument.currency, date),
      isSinceClose: (trade, quote) => isSincePreviousClose(instrument.kind, trade, quote),
    },
    range,
    today,
  );
}

/** Each stock's trades, in today's units. For a trade just as it was made, read `portfolio.trades`. */
export function tradesByInstrument(portfolio: Pick<Portfolio, 'trades' | 'splits'>): Map<string, Trade[]> {
  const groups = new Map<string, Trade[]>();
  for (const trade of inUnitsNow(portfolio.trades, portfolio.splits)) {
    const group = groups.get(trade.instrumentId);
    if (group) group.push(trade);
    else groups.set(trade.instrumentId, [trade]);
  }
  return groups;
}

/** One stock's trades, in today's units. */
export function tradesOf({ trades, splits }: Pick<Portfolio, 'trades' | 'splits'>, instrumentId: string): Trade[] {
  return inUnitsNow(trades.filter((trade) => trade.instrumentId === instrumentId), splits);
}

/** What is held of one stock now. */
export function positionOf(portfolio: Pick<Portfolio, 'trades' | 'splits'>, instrumentId: string): Position {
  return buildPosition(tradesOf(portfolio, instrumentId));
}
