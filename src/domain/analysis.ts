import { closeOn } from './dailySeries';
import { averageAndSpread } from './indicators';
import { buildPosition, inTradeOrder, type Position } from './position';
import { isLeftOver } from './splitRecord';
import type { DailyClose, IsoDate, Trade } from './types';

/**
 * Sums for the analysis chart. Every list of days here is already in the home currency, at each
 * day's own exchange rate, and starts with the oldest.
 */
export interface DayValue {
  date: IsoDate;
  value: number;
}

/** Ends the history at the live price. A day the history already has is stretched to include it. */
export function withLivePrice(days: readonly DailyClose[], live: { date: IsoDate; price: number } | null): readonly DailyClose[] {
  const last = days.at(-1);
  if (!live || (last && live.date < last.date)) return days;
  const { date, price } = live;
  if (last?.date !== date) return [...days, { date, close: price }];
  const { open, high, low } = last;
  const others = open === undefined || high === undefined || low === undefined ? {} : { high: Math.max(high, price), low: Math.min(low, price) };
  return [...days.slice(0, -1), { ...last, close: price, ...others }];
}

/**
 * What was held at the end of each day, or null before the first trade. A trade on a day with no
 * price counts from the next that has one. One newer than every price counts on the last day.
 */
export function positionsByDay(days: readonly DailyClose[], trades: readonly Trade[]): (Position | null)[] {
  const ordered = inTradeOrder(trades);
  let counted = 0;
  let position: Position | null = null;
  return days.map(({ date }, index) => {
    let next = counted;
    if (index === days.length - 1) next = ordered.length;
    else while ((ordered[next]?.date ?? '9999') <= date) next += 1;
    if (next > counted) position = buildPosition(ordered.slice(0, next));
    counted = next;
    return position;
  });
}

/** The value of the units held, from the first trade on. */
export function holdingValues(days: readonly DailyClose[], positions: readonly (Position | null)[]): DayValue[] {
  return days.flatMap(({ date, close }, index) => {
    const position = positions[index];
    return position ? [{ date, value: position.units * close }] : [];
  });
}

export interface TradeDetail {
  trade: Trade;
  unitsAfter: number;
  /** On a sale: what it made against the average cost just before it. */
  profit: number | null;
  profitPercent: number | null;
}

/** The trades that belong to one day on the chart. */
export interface TradeDay {
  date: IsoDate;
  trades: TradeDetail[];
}

export function tradeDays(days: readonly DailyClose[], trades: readonly Trade[]): TradeDay[] {
  const ordered = inTradeOrder(trades);
  const groups = new Map<IsoDate, TradeDetail[]>();
  ordered.forEach((trade, index) => {
    if (isLeftOver(trade) || trade.date < (days[0]?.date ?? '9999')) return;
    const date = (days.find((day) => day.date >= trade.date) ?? days.at(-1))?.date;
    if (date === undefined) return;
    const before = buildPosition(ordered.slice(0, index));
    const after = buildPosition(ordered.slice(0, index + 1));
    const profit = trade.side === 'sell' ? after.salesProfit - before.salesProfit : null;
    const cost = trade.totalHome - (profit ?? 0);
    const detail = { trade, unitsAfter: after.units, profit, profitPercent: profit === null || cost <= 0 ? null : (profit / cost) * 100 };
    groups.set(date, [...(groups.get(date) ?? []), detail]);
  });
  return [...groups].map(([date, details]) => ({ date, trades: details }));
}

/**
 * Each stock's change since one shared day, in %. When one of them has no price that far back, all
 * start on its first day: starting each on its own day would not be a fair comparison.
 */
export function compareFrom(stocks: readonly (readonly DailyClose[])[], start: IsoDate): { from: IsoDate; lines: DayValue[][] } {
  const from = stocks.reduce((latest, days) => (days[0] && days[0].date > latest ? days[0].date : latest), start);
  const lines = stocks.map((days) => {
    const base = lastCloseBy(days, from);
    if (base === null) return [];
    const since = days.filter(({ date }) => date > from).map(({ date, close }) => ({ date, value: (close / base - 1) * 100 }));
    return [{ date: from, value: 0 }, ...since];
  });
  return { from, lines };
}

export interface Ratio {
  values: DayValue[];
  average: number;
  deviation: number;
}

/** One stock's price divided by another's, on the days both have a price. */
export function ratioOf(top: readonly DailyClose[], bottom: readonly DailyClose[], from: IsoDate): Ratio | null {
  const divisors = new Map(bottom.map(({ date, close }) => [date, close]));
  const values = top.flatMap(({ date, close }) => {
    const divisor = divisors.get(date);
    return date >= from && divisor ? [{ date, value: close / divisor }] : [];
  });
  const spread = averageAndSpread(values.map(({ value }) => value));
  return spread && values.length > 1 ? { values, ...spread } : null;
}

/** Where a ratio is now, for the end of a sentence. */
export function describeRatio({ now, average, deviation }: { now: number; average: number; deviation: number }): string {
  // Tiny errors of decimal arithmetic are not a spread.
  const away = deviation < average * 1e-9 ? 0 : (now - average) / deviation;
  if (Math.abs(away) < 0.5) return 'close to its average';
  return `${Math.abs(away).toFixed(1)} standard deviations ${away > 0 ? 'above' : 'below'} its average`;
}

function lastCloseBy(days: readonly DailyClose[], date: IsoDate): number | null {
  return closeOn({ currency: 'AUD', closes: [...days] }, date);
}
