import { addDays } from './dates';
import { moneyMoved } from './moneyFlows';
import { SMALLEST_TRADE, settlingMove, type PlanShare } from './tradePlan';
import type { IsoDate, Movement } from './types';

/** Whether to raise cash or spend it, from fixed rules. It knows nothing of news, results or the economy. */
export type CashCall = 'sell-big' | 'sell' | 'hold' | 'buy' | 'buy-big';

/** How the shares are priced as a whole, by RSI and Bollinger Bands. */
export type Mood = 'dear' | 'cheap' | 'usual';

export interface CashGoals {
  /** The part of shares and cash to keep in cash, in %. It is a middle, not a line: cash runs under it when shares are cheap and over it when they are dear. */
  percent: number;
  /** What the user takes out each month, in the home currency. Zero if nothing. */
  monthlyOut: number;
  /** How many months of that to keep whatever prices do. */
  months: number;
}

/** How many months of what is taken out to keep, until the user says. */
export const USUAL_MONTHS = 6;

/** Whether saved goals can be trusted. */
export function areCashGoals(value: unknown): value is CashGoals {
  if (typeof value !== 'object' || value === null) return false;
  const { percent, monthlyOut, months } = value as Partial<Record<keyof CashGoals, unknown>>;
  const isWithin = (figure: unknown, most: number) => typeof figure === 'number' && figure >= 0 && figure <= most;
  return isWithin(percent, 100) && isWithin(monthlyOut, 1e9) && isWithin(months, 120);
}

/** What usually goes out in a month, from the last three months of records. Null if nothing did. */
export function usualMonthlyOut(movements: readonly Movement[], today: IsoDate): number | null {
  const { moneyOut } = moneyMoved(movements.filter(({ date }) => date <= today), addDays(today, -91));
  return moneyOut > 0 ? Math.round(moneyOut / 3) : null;
}

export interface CashAdvice {
  call: CashCall;
  /** What to raise or spend, in the home currency. Zero to hold. */
  amount: number;
  mood: Mood;
  /** Set when cash is under the months the user wants to keep, which outranks prices. */
  isShort: boolean;
  /** Set when it would act, but too much is settling after big moves. */
  isWaiting: boolean;
  cashPercent: number;
  /** How long the cash lasts. Null if nothing is taken out. */
  monthsLeft: number | null;
  /** The part of the shares' value in a long fall, and in a long rise, from 0 to 1. */
  falling: number;
  rising: number;
}

/** How stretched the shares must be, on average by value, to count as dear or cheap. */
const STRETCHED = 0.4;
/** How far cash may go over the goal when shares are dear, and under it when they are cheap. */
const SWING = 0.25;

/** The part of the shares' value that must have a history, or the rest could change the answer. */
const ENOUGH_KNOWN = 0.8;

/** Null when there is too little to go on. */
export function adviseOnCash(shares: readonly PlanShare[], cash: number, { percent, monthlyOut, months }: CashGoals): CashAdvice | null {
  const known = shares.flatMap(({ units, priceHome, signal }) => (signal ? [{ value: units * priceHome, signal }] : []));
  const knownValue = known.reduce((sum, { value }) => sum + value, 0);
  const sharesValue = shares.reduce((sum, { units, priceHome }) => sum + units * priceHome, 0);
  if (sharesValue <= 0 || knownValue < sharesValue * ENOUGH_KNOWN) return null;
  const partOf = (count: (each: (typeof known)[number]) => number) => known.reduce((sum, each) => sum + each.value * count(each), 0) / knownValue;
  const stretch = partOf(({ signal }) => signal.stretch);
  const mood: Mood = stretch >= STRETCHED ? 'dear' : stretch <= -STRETCHED ? 'cheap' : 'usual';

  const total = sharesValue + cash;
  const floor = monthlyOut * months;
  const goal = (total * percent) / 100;
  // Selling after a fall locks it in, so half the months are enough to wait on.
  const needed = mood === 'cheap' ? floor / 2 : floor;
  const isShort = cash < needed;

  const facts = {
    mood, isShort, isWaiting: false, cashPercent: total > 0 ? (cash / total) * 100 : 0, monthsLeft: monthlyOut > 0 ? Math.max(0, cash) / monthlyOut : null,
    falling: partOf(({ signal }) => Number(signal.trend?.direction === 'fall')), rising: partOf(({ signal }) => Number(signal.trend?.direction === 'rise')),
  };
  const act = (side: 'sell' | 'buy', amount: number, isBig: boolean): CashAdvice => {
    const ready = shares.reduce((sum, share) => sum + (settlingMove(side, share) ? 0 : share.units * share.priceHome), 0);
    // Selling can't take more than has settled, and buying needs half of it settled, or it would all go to a few.
    const isWaiting = side === 'sell' ? ready < SMALLEST_TRADE : ready < sharesValue / 2;
    const most = isWaiting ? 0 : Math.min(amount, side === 'sell' ? ready : cash);
    return most < SMALLEST_TRADE ? { ...facts, isWaiting: isWaiting && amount >= SMALLEST_TRADE, call: 'hold', amount: 0 } : { ...facts, call: isBig ? `${side}-big` : side, amount: most };
  };

  if (mood === 'dear') {
    const wanted = Math.max(goal * (1 + SWING), floor);
    return act('sell', wanted - cash, isShort || cash <= goal * (1 - SWING));
  }
  if (isShort) return act('sell', needed - cash, false);
  if (mood === 'cheap') return act('buy', cash - Math.max(goal * (1 - SWING), floor), cash >= goal * (1 + SWING));
  return { ...facts, call: 'hold', amount: 0 };
}
