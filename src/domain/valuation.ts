import { closeOn } from './dailySeries';
import { addDays } from './dates';
import { buildPosition, type Position } from './position';
import { rangeStart, type Range } from './range';
import type { DailySeries, IsoDate, Quote, Trade } from './types';

const DUST = 1e-9;

export interface Gain {
  /** In the home currency. */
  amount: number;
  /** What the percentage is measured against: the most money that was in shares at once (`mostInvested`). */
  base: number;
  /** What was already there when the range began. */
  start: number;
  /** Money that went in and out after that. */
  flows: readonly MoneyFlow[];
  /** Set when the gain covers less than the range asked for, because records start later. */
  since: IsoDate | null;
}

/** A purchase, or a sale, which is below zero. In the home currency. */
export interface MoneyFlow extends Pick<Trade, 'date' | 'enteredAt'> {
  amount: number;
}

export interface HoldingInputs {
  trades: readonly Trade[];
  quote: Quote | undefined;
  /** Home currency per unit of the instrument's currency, now. */
  rate: number | null;
  history: DailySeries | null;
  /** The same rate on a past date. */
  rateOn: (date: IsoDate) => number | null;
  /** Whether a trade was made after the price's previous close. */
  isSinceClose: (trade: Trade, quote: Quote) => boolean;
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
  if (range === '1D') return gainSinceClose(inputs, position, value, today);
  const start = rangeStart(range, today);
  return start === null ? gainFromStart(inputs.trades, value) : gainSince(start, inputs, value);
}

/** What was already held counts from the previous close, and what was bought or sold since then from its own price. */
function gainSinceClose({ trades, quote, rate, isSinceClose }: HoldingInputs, { units }: Position, value: number, today: IsoDate): Gain | null {
  if (!quote || rate === null) {
    // Only what was sold gets here. Without a price, a sale that may be today's can't be counted.
    return trades.some(({ side, date }) => side === 'sell' && date >= addDays(today, -1)) ? null : makeGain(value, 0);
  }
  const since = trades.filter((trade) => trade.side !== 'opening' && isSinceClose(trade, quote));
  const unitsBefore = since.reduce((sum, trade) => sum + (trade.side === 'sell' ? trade.units : -trade.units), units);
  if (unitsBefore < DUST) return makeGain(value, 0, flowsOf(since));
  return quote.previousClose === null ? null : makeGain(value, unitsBefore * quote.previousClose * rate, flowsOf(since));
}

/** Made or lost on the units still held, against the average paid for them. Sales are left out. */
export function heldGain({ value, position }: Pick<HoldingValue, 'value' | 'position'>): Gain | null {
  return value === null ? null : makeGain(value, position.costHome);
}

/** Everything made or lost, on what has been sold as well as what is still held. */
export function gainFromStart(trades: readonly Trade[], value: number): Gain {
  const opening = trades.filter(({ side }) => side === 'opening').reduce((sum, { totalHome }) => sum + totalHome, 0);
  return makeGain(value, opening, flowsOf(trades));
}

/**
 * Gain since a date, leaving out money added or taken away:
 *
 *   gain = value now − value at the start − purchases since + sales since
 *   gain % = gain ÷ the most money in shares at once since the start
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

  let atStart = 0;
  let since: IsoDate | null = null;

  const unitsAtStart = buildPosition(inputs.trades.filter((trade) => trade.date <= start)).units;
  if (unitsAtStart > 0) {
    const startValue = marketValue(unitsAtStart, start);
    if (startValue === null) return null;
    atStart += startValue;
  }

  const tradesSince = inputs.trades.filter((trade) => trade.date > start);
  for (const trade of tradesSince) {
    if (trade.side !== 'opening') continue;
    const openingValue = marketValue(trade.units, trade.date);
    if (openingValue === null) return null;
    atStart += openingValue;
    since = laterDate(since, trade.date);
  }
  return makeGain(value, atStart, flowsOf(tradesSince), since);
}

function makeGain(value: number, start: number, flows: readonly MoneyFlow[] = [], since: IsoDate | null = null): Gain {
  const amount = flows.reduce((sum, flow) => sum - flow.amount, value - start);
  return { amount, base: mostInvested(start, flows), start, flows, since };
}

/** An opening position is left out, because no sale here paid for it. It counts from the start instead. */
function flowsOf(trades: readonly Trade[]): MoneyFlow[] {
  return trades.filter(({ side }) => side !== 'opening')
    .map(({ side, totalHome, date, enteredAt }) => ({ date, enteredAt, amount: side === 'sell' ? -totalHome : totalHome }));
}

/**
 * The most money that was in shares at once. A sale takes money back out, so buying something else with it
 * adds nothing. Adding up every purchase instead would count that money again each time, and make a loss
 * look small. A loss can never be more than this, so it never passes 100%.
 */
function mostInvested(start: number, flows: readonly MoneyFlow[]): number {
  let invested = start;
  let most = start;
  for (const { amount } of [...flows].sort((a, b) => a.date.localeCompare(b.date) || a.enteredAt - b.enteredAt)) {
    invested += amount;
    most = Math.max(most, invested);
  }
  return most;
}

export function gainPercent(gain: Pick<Gain, 'amount' | 'base'>): number | null {
  return gain.base > 0 ? (gain.amount / gain.base) * 100 : null;
}

export interface TotalGain extends Gain {
  /** How many holdings had to be left out because a price was missing. */
  missing: number;
}

/** The base is worked out again from all the flows together, because one stock's sale can pay for another. */
export function sumGains(gains: readonly (Gain | null)[]): TotalGain {
  const flows: MoneyFlow[] = [];
  const total: TotalGain = { amount: 0, base: 0, start: 0, flows, since: null, missing: 0 };
  for (const gain of gains) {
    if (!gain) {
      total.missing += 1;
      continue;
    }
    total.amount += gain.amount;
    total.start += gain.start;
    for (const flow of gain.flows) flows.push(flow);
    total.since = laterDate(total.since, gain.since);
  }
  total.base = mostInvested(total.start, flows);
  return total;
}

function laterDate(a: IsoDate | null, b: IsoDate | null): IsoDate | null {
  if (a === null || b === null) return a ?? b;
  return a > b ? a : b;
}
