import { assetsNow } from './assets';
import { cashNow } from './cashRecord';
import { closeOn } from './dailySeries';
import { addDays, localDate } from './dates';
import { incomeBetween, type Income } from './moneyFlows';
import { readRecord, type HistoryPoint } from './pastRecord';
import { tradesByInstrument, type MarketView } from './portfolioSummary';
import { buildPosition } from './position';
import { inUnitsNow } from './splitRecord';
import type { IsoDate, Portfolio, PricePoint, Timestamp } from './types';

export interface PortfolioHistory {
  points: HistoryPoint[];
  /** Stocks that had no price for some of the time, and were counted at their cost. */
  atCost: string[];
  /** The first day cash is known, when that is after the start. Before it, cash is counted as nothing. */
  cashFrom: IsoDate | null;
}

/**
 * What was made or lost from the first point until now, dividends and other fees included. The value can't show it, because
 * money put in or taken out moves the value too. Null if there is nothing to measure from.
 */
export function gainSince(first: HistoryPoint | undefined, now: HistoryPoint, isFromStart: boolean): number | null {
  if (!first) return null;
  return isFromStart ? now.profit : now.profit - first.profit;
}

const NOTHING: PortfolioHistory = { points: [], atCost: [], cashFrom: null };

/**
 * One point for each weekday, from the start of a range (or the first record) up to yesterday. An asset may be
 * valued long before the first trade, so only a graph that shows assets starts there (`withAssets`).
 */
export function dailyHistory(
  portfolio: Portfolio,
  market: Pick<MarketView, 'historyOf' | 'rateOn'>,
  from: IsoDate | null,
  today: IsoDate,
  withAssets = false,
): PortfolioHistory {
  const record = readRecord(portfolio);
  const [firstDate] = [record?.firstDate, withAssets ? record?.assetsFrom : null].filter((date) => date != null).sort();
  if (!record || !firstDate) return NOTHING;
  const atCost = new Set<string>();
  const start = from !== null && from > firstDate ? from : firstDate;
  const series = new Map(Object.keys(portfolio.instruments).map((id) => [id, market.historyOf(id)]));
  const points: HistoryPoint[] = [];

  for (let date = start; date < today; date = addDays(date, 1)) {
    if (isWeekend(date) && date !== start) continue;
    const priceOf = (id: string) => {
      const closes = series.get(id);
      const close = closes ? closeOn(closes, date) : null;
      const rate = closes ? market.rateOn(closes.currency, date) : null;
      return close === null || rate === null ? null : close * rate;
    };
    points.push({ time: Date.parse(`${date}T00:00:00Z`), ...record.worthOn(date, priceOf, atCost) });
  }
  return { points, atCost: [...atCost], cashFrom: record.cashFrom !== null && record.cashFrom > start ? record.cashFrom : null };
}

/** The moment now, at live prices, or the last close of a stock with none. It uses the same cash as Home, so the two agree. */
export function currentPoint(portfolio: Portfolio, market: Pick<MarketView, 'quoteOf' | 'rateOf' | 'historyOf'>, now: Timestamp): HistoryPoint {
  const record = readRecord(portfolio);
  const priceOf = (id: string) => {
    return homePrice(portfolio, market, id, market.quoteOf(id)?.price ?? market.historyOf(id)?.closes.at(-1)?.close ?? null);
  };
  const { stocks = 0, profit = 0, cash: recorded = 0 } = record?.worthOn(localDate(now), priceOf, new Set()) ?? {};
  // Without a file or a typed balance, the records are the best there is.
  const cash = cashNow(portfolio)?.balance ?? recorded;
  const value = stocks + cash;
  const assets = assetsNow(portfolio);
  return { time: now, stocks, cash, value, assets, total: value + assets, profit };
}

/** Everything made or lost since the start. The parts add up to the profit on the graph. */
export interface ProfitSplit extends Income {
  /** On what has been sold, against the average cost at the time. */
  sold: number;
  /** On what is still held. */
  held: number;
  total: number;
  hasSales: boolean;
}

/** Whether anything was really sold. A split that the broker recorded as a sale doesn't count. */
export function hasSales(portfolio: Pick<Portfolio, 'trades' | 'splits'>): boolean {
  return inUnitsNow(portfolio.trades, portfolio.splits).some(({ side, units }) => side === 'sell' && units > 0);
}

export function splitProfit(portfolio: Portfolio, { profit, time }: Pick<HistoryPoint, 'profit' | 'time'>): ProfitSplit {
  const sold = [...tradesByInstrument(portfolio).values()].reduce((sum, trades) => sum + buildPosition(trades).salesProfit, 0);
  const { dividends, other } = incomeBetween(portfolio.movements, null, localDate(time));
  return { sold, held: profit - sold - dividends - other, dividends, other, total: profit, hasSales: hasSales(portfolio) };
}

/**
 * The time since `from` in small steps. `prices` holds each stock's own prices, in its own currency, and
 * may start earlier. Until a stock's first price, that price stands in. All at the current exchange rate.
 */
export function intradayHistory(
  portfolio: Portfolio,
  market: Pick<MarketView, 'quoteOf' | 'rateOf'>,
  prices: ReadonlyMap<string, readonly PricePoint[]>,
  from: Timestamp,
): PortfolioHistory {
  const record = readRecord(portfolio);
  if (!record?.firstDate) return NOTHING;
  const atCost = new Set<string>();
  const times = [...new Set([...prices.values()].flat().map((point) => point.time))].filter((time) => time >= from).sort((a, b) => a - b);
  const next = new Map<string, number>();
  const latest = new Map<string, number | null>();
  for (const id of Object.keys(portfolio.instruments)) {
    latest.set(id, homePrice(portfolio, market, id, prices.get(id)?.[0]?.price ?? market.quoteOf(id)?.price ?? null));
  }

  const points = times.map((time) => {
    for (const [id, own] of prices) {
      let index = next.get(id) ?? 0;
      for (let point = own[index]; point && point.time <= time; point = own[index]) {
        latest.set(id, homePrice(portfolio, market, id, point.price));
        index += 1;
      }
      next.set(id, index);
    }
    return { time, ...record.worthOn(localDate(time), (id) => latest.get(id) ?? null, atCost) };
  });
  return { points, atCost: [...atCost], cashFrom: null };
}

/**
 * While some stocks are still being updated, a total can only be drawn as far as the oldest of them
 * goes. Past that, they would be counted at an earlier day's price beside the new ones.
 */
export function upToOldest(prices: ReadonlyMap<string, readonly PricePoint[]>, isOld: (id: string) => boolean): ReadonlyMap<string, readonly PricePoint[]> {
  const ends = [...prices].filter(([id]) => id.startsWith('stock:') && isOld(id)).map(([, own]) => own.at(-1)?.time ?? 0);
  if (ends.length === 0) return prices;
  const end = Math.min(...ends);
  return new Map([...prices].map(([id, own]) => [id, own.filter(({ time }) => time <= end)]));
}

function homePrice(portfolio: Portfolio, market: Pick<MarketView, 'rateOf'>, id: string, price: number | null): number | null {
  const instrument = portfolio.instruments[id];
  const rate = instrument ? market.rateOf(instrument.currency) : null;
  return price === null || rate === null ? null : price * rate;
}

function isWeekend(date: IsoDate): boolean {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 || day === 6;
}
