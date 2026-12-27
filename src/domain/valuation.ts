import { closeOn } from './dailySeries';
import { buildPosition, type Position } from './position';
import { rangeStart, type Range } from './range';
import type { DailySeries, IsoDate, Quote, Trade } from './types';

export interface Gain {
  /** In the home currency. */
  amount: number;
  /** What the percentage is measured against. */
  base: number;
  /** Set when the gain covers less than the range asked for, because records start later. */
  since: IsoDate | null;
}

export interface HoldingInputs {
  trades: readonly Trade[];
  quote: Quote | undefined;
  /** Home currency per unit of the instrument's currency, now. */
  rate: number | null;
  history: DailySeries | null;
  /** The same rate on a past date. */
  rateOn: (date: IsoDate) => number | null;
}

export interface HoldingValue {
  position: Position;
  /** Null when a price or exchange rate is missing. Never zero in its place. */
  value: number | null;
  gain: Gain | null;
}

export function valueHolding(inputs: HoldingInputs, range: Range, today: IsoDate): HoldingValue {
  const position = buildPosition(inputs.trades);
  const { quote, rate } = inputs;
  const value = position.units === 0 ? 0 : quote && rate !== null ? position.units * quote.price * rate : null;
  return { position, value, gain: value === null ? null : gainOver(range, inputs, position, value, today) };
}

function gainOver(range: Range, inputs: HoldingInputs, position: Position, value: number, today: IsoDate): Gain | null {
  if (range === '1D') {
    const { quote, rate } = inputs;
    if (position.units === 0) return { amount: 0, base: 0, since: null };
    if (!quote || rate === null || quote.previousClose === null) return null;
    const base = position.units * quote.previousClose * rate;
    return { amount: value - base, base, since: null };
  }
  const start = rangeStart(range, today);
  if (start === null) return { amount: value - position.costHome, base: position.costHome, since: null };
  return gainSince(start, inputs, value);
}

/**
 * Gain since a date, leaving out money added or taken away:
 *
 *   gain = value now − value at the start − purchases since + sales since
 *   gain % = gain ÷ (value at the start + purchases since)
 *
 * An opening position joins at its market value on the day it was entered, because
 * what it did before then is not known.
 */
function gainSince(start: IsoDate, inputs: HoldingInputs, value: number): Gain | null {
  const marketValue = (units: number, date: IsoDate): number | null => {
    const close = inputs.history && closeOn(inputs.history, date);
    const rate = inputs.rateOn(date);
    return close === null || rate === null ? null : units * close * rate;
  };

  let base = 0;
  let salesSince = 0;
  let since: IsoDate | null = null;

  const unitsAtStart = buildPosition(inputs.trades.filter((trade) => trade.date <= start)).units;
  if (unitsAtStart > 0) {
    const startValue = marketValue(unitsAtStart, start);
    if (startValue === null) return null;
    base += startValue;
  }

  for (const trade of inputs.trades) {
    if (trade.date <= start) continue;
    if (trade.side === 'sell') {
      salesSince += trade.totalHome;
    } else if (trade.side === 'buy') {
      base += trade.totalHome;
    } else {
      const openingValue = marketValue(trade.units, trade.date);
      if (openingValue === null) return null;
      base += openingValue;
      since = laterDate(since, trade.date);
    }
  }
  return { amount: value + salesSince - base, base, since };
}

export function gainPercent(gain: Pick<Gain, 'amount' | 'base'>): number | null {
  return gain.base > 0 ? (gain.amount / gain.base) * 100 : null;
}

export interface TotalGain extends Gain {
  /** How many holdings had to be left out because a price was missing. */
  missing: number;
}

export function sumGains(gains: readonly (Gain | null)[]): TotalGain {
  const total: TotalGain = { amount: 0, base: 0, since: null, missing: 0 };
  for (const gain of gains) {
    if (!gain) {
      total.missing += 1;
      continue;
    }
    total.amount += gain.amount;
    total.base += gain.base;
    total.since = laterDate(total.since, gain.since);
  }
  return total;
}

function laterDate(a: IsoDate | null, b: IsoDate | null): IsoDate | null {
  if (a === null || b === null) return a ?? b;
  return a > b ? a : b;
}
