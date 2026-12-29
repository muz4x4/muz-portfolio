import { cashByDay, cashNow, hasCashRecords, isCashWorkedOut } from './cashRecord';
import { closeOn } from './dailySeries';
import { addDays, localDate } from './dates';
import { tradesByInstrument, type MarketView } from './portfolioSummary';
import { buildPosition } from './position';
import type { IsoDate, Movement, Portfolio, PricePoint, Timestamp } from './types';

/** What the portfolio was worth at one moment, in the home currency. */
export interface HistoryPoint {
  time: Timestamp;
  stocks: number;
  cash: number;
  /** Stocks and cash together. */
  value: number;
  /** Made or lost on stocks since the start, sold ones included. Money in or out never changes it. */
  profit: number;
}

export interface PortfolioHistory {
  points: HistoryPoint[];
  /** Stocks that had no price for some of the time, and were counted at their cost. */
  atCost: string[];
  /** The first day cash is known, when that is after the start. Before it, cash is counted as nothing. */
  cashFrom: IsoDate | null;
}

/**
 * What was made or lost on stocks from the first point until now. The value can't show it, because
 * money put in or taken out moves the value too. Null if there is nothing to measure from.
 */
export function gainSince(first: HistoryPoint | undefined, now: HistoryPoint, isFromStart: boolean): number | null {
  if (!first) return null;
  return isFromStart ? now.profit : now.profit - first.profit;
}

/** Money put in and taken out, both as positive amounts. `after` leaves out that day and any before it. */
export function moneyMoved(movements: readonly Movement[], after: IsoDate | null): { moneyIn: number; moneyOut: number } {
  let [moneyIn, moneyOut] = [0, 0];
  for (const { kind, amount, date } of movements) {
    if (after !== null && date <= after) continue;
    if (kind === 'money-in') moneyIn += amount;
    if (kind === 'money-out') moneyOut -= amount;
  }
  return { moneyIn, moneyOut };
}

const NOTHING: PortfolioHistory = { points: [], atCost: [], cashFrom: null };

/** One point for each weekday, from the start of a range (or the first record) up to yesterday. */
export function dailyHistory(
  portfolio: Portfolio,
  market: Pick<MarketView, 'historyOf' | 'rateOn'>,
  from: IsoDate | null,
  today: IsoDate,
): PortfolioHistory {
  const record = readRecord(portfolio);
  if (!record) return NOTHING;
  const atCost = new Set<string>();
  const start = from !== null && from > record.firstDate ? from : record.firstDate;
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
  return { time: now, stocks, cash, value: stocks + cash, profit };
}

/** Everything made or lost on stocks since the start. The two parts add up to the profit on the graph. */
export interface ProfitSplit {
  /** On what has been sold, against the average cost at the time. */
  sold: number;
  /** On what is still held. */
  held: number;
  total: number;
  hasSales: boolean;
}

export function splitProfit(portfolio: Portfolio, { profit }: Pick<HistoryPoint, 'profit'>): ProfitSplit {
  const sold = [...tradesByInstrument(portfolio).values()].reduce((sum, trades) => sum + buildPosition(trades).salesProfit, 0);
  return { sold, held: profit - sold, total: profit, hasSales: portfolio.trades.some(({ side }) => side === 'sell') };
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
  if (!record) return NOTHING;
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

export interface Flow {
  /** The latest day in the group. */
  date: IsoDate;
  /** Above zero for money in, below for money out. */
  amount: number;
  count: number;
}

export type FlowPeriod = 'day' | 'month' | 'year';

/** Money in and money out, added up by period but never set against each other. Oldest first. */
export function groupFlows(movements: readonly Movement[], period: FlowPeriod): Flow[] {
  const length = { day: 10, month: 7, year: 4 }[period];
  const groups = new Map<string, Flow>();
  for (const { kind, date, amount } of movements) {
    if (kind !== 'money-in' && kind !== 'money-out') continue;
    const id = `${date.slice(0, length)} ${kind}`;
    const group = groups.get(id);
    groups.set(id, { date: group && group.date > date ? group.date : date, amount: (group?.amount ?? 0) + amount, count: (group?.count ?? 0) + 1 });
  }
  return [...groups.values()].sort((a, b) => a.date.localeCompare(b.date) || b.amount - a.amount);
}

type Worth = Omit<HistoryPoint, 'time'>;
type PriceOf = (instrumentId: string) => number | null;

/** The records replayed, so any past day can be looked up. Null when there are none. */
function readRecord(portfolio: Portfolio) {
  const cash = cashSteps(portfolio);
  const stocks = [...tradesByInstrument(portfolio)].map(([id, trades]) => {
    const dates = [...new Set(trades.map((trade) => trade.date))].sort();
    return { id, steps: dates.map((date) => ({ date, value: buildPosition(trades.filter((trade) => trade.date <= date)) })) };
  });
  const firstDate = [...stocks.map(({ steps }) => steps), cash.steps].flatMap((steps) => steps[0]?.date ?? []).sort()[0];
  if (firstDate === undefined) return null;

  function worthOn(date: IsoDate, priceOf: PriceOf, atCost: Set<string>): Worth {
    let held = 0;
    let profit = 0;
    for (const { id, steps } of stocks) {
      const position = stepOn(steps, date);
      if (!position) continue;
      profit += position.salesProfit;
      if (position.units === 0) continue;
      const price = priceOf(id);
      if (price === null) atCost.add(id);
      const value = price === null ? position.costHome : position.units * price;
      held += value;
      profit += value - position.costHome;
    }
    const balance = stepOn(cash.steps, date) ?? 0;
    return { stocks: held, cash: balance, value: held + balance, profit };
  }
  return { firstDate, worthOn, cashFrom: cash.from };
}

interface Step<T> {
  date: IsoDate;
  value: T;
}

/** The value set on a date, or on the last one before it. */
function stepOn<T>(steps: readonly Step<T>[], date: IsoDate): T | null {
  return steps.findLast((step) => step.date <= date)?.value ?? null;
}

/**
 * Cash after each day that changed it. Where a broker's file is loaded, only the records count, and an
 * override shows only as the cash now. With money in typed by hand, the records count up to the last
 * movement, then any balance typed since. With no such records, only typed balances count.
 */
function cashSteps(portfolio: Portfolio): { steps: Step<number>[]; from: IsoDate | null } {
  if (isCashWorkedOut(portfolio)) return { steps: cashByDay(portfolio), from: null };
  const typed = [...portfolio.cashEntries]
    .sort((a, b) => a.enteredAt - b.enteredAt)
    .map((entry) => ({ date: localDate(entry.enteredAt), value: entry.balance }));
  if (!hasCashRecords(portfolio)) return { steps: typed, from: typed[0]?.date ?? null };

  const covered = portfolio.movements.reduce((latest, { date }) => (date > latest ? date : latest), '');
  const since = typed.filter((entry) => entry.date > covered);
  const firstTyped = since[0]?.date ?? '9999';
  return { steps: [...cashByDay(portfolio).filter(({ date }) => date < firstTyped), ...since], from: null };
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
