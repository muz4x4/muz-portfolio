import { HOLDING_LIMIT, type BigMove, type CashAdvice, type CashCall, type CashGoals, type PlannedTrade, type PlanSide, type PriceSignal } from '../../domain';
import { formatDate, formatMoney } from '../../ui';

/** Words for the cash and shares screen. Each states what a rule saw. None says what a price will do. */

export const CALLS: Record<CashCall, string> = { 'sell-big': 'Sell big', sell: 'Sell', hold: 'Hold', buy: 'Buy', 'buy-big': 'Buy big' };

const MOODS: Record<CashAdvice['mood'], string> = {
  dear: 'Your shares are overbought as a group.',
  cheap: 'Your shares are oversold as a group.',
  usual: 'Your shares are neither overbought nor oversold as a group.',
};

/** Where cash stands, how the shares are priced, and what the two add up to. */
export function describeAdvice(advice: CashAdvice, { percent, monthlyOut, months }: CashGoals, isHidden: boolean): string {
  const { cashPercent, monthsLeft, mood, falling, rising } = advice;
  const covers = monthsLeft === null ? '' : `, enough for ${countMonths(monthsLeft)} of what you take out`;
  const cash = `Cash is ${Math.round(cashPercent)}% of your shares and cash${covers}. You like about ${percent}%.`;
  const trend = falling > 0.5 ? ' Most of their value is in a long fall.' : rising > 0.5 ? ' Most of their value is in a long rise.' : '';
  return `${cash} ${MOODS[mood]}${trend} ${conclude(advice, monthlyOut * months > 0 ? countMonths(months) : null, formatMoney(advice.amount, { isHidden }))}`;
}

function conclude({ call, mood, isShort, isWaiting, monthsLeft }: CashAdvice, kept: string | null, amount: string): string {
  if (call === 'sell' || call === 'sell-big') {
    if (mood === 'cheap') return `Cash is very low, so your rules would raise only ${amount}, to sell little while prices are down.`;
    if (isShort) return `That’s under the ${kept} you want to keep, so your rules would raise ${amount}.`;
    return `Your rules would use that to top up cash by ${amount}.`;
  }
  if (call === 'buy' || call === 'buy-big') return `Your rules would buy back up to ${amount}${kept ? ` and still keep ${kept} of cash` : ''}.`;
  if (isWaiting) return `Your rules would ${isShort || mood === 'dear' ? 'raise cash' : 'buy'}, but wait for your shares to settle after big moves.`;
  if (isShort) return 'Cash is a little low, but not by enough to be worth a trade.';
  if (mood === 'dear') return 'You already hold plenty of cash, so there’s no need to sell.';
  if (mood === 'cheap') return 'There’s no cash to spare for buying, and it’s a poor time to sell.';
  return monthsLeft === null ? 'So there’s no reason to do either.' : 'So your rules would live off the cash for now.';
}

/** The trade against what is held now, such as "80% of your $3,671 holding". */
export function describePart(side: PlanSide, { share: { units: held, value }, units }: PlannedTrade, isHidden: boolean): string {
  const percent = (units / held) * 100;
  // Rounding must not make some look like none, or most look like all.
  const shown = percent < 1 ? 'Under 1%' : `${percent < 100 ? Math.min(99, Math.round(percent)) : Math.round(percent)}%`;
  const holding = `your ${formatMoney(value, { isHidden })} holding`;
  return side === 'sell' ? `${shown} of ${holding}` : `Adds ${shown.toLowerCase()} to ${holding}`;
}

/** Why this share, and why this much of it. */
export function describeTrade(side: PlanSide, { share: { signal, lean, units: held }, units, isLimited }: PlannedTrade): string {
  // Whole shares can take it a little past the limit, and `describePart` says how far.
  const limit = isLimited && Math.round((units / held) * 100) <= HOLDING_LIMIT * 100 ? ` Held to ${HOLDING_LIMIT * 100}% of your holding.` : '';
  if (!signal) return `Too little price history to judge, so it leans neither way.${limit}`;
  const way = Math.abs(lean) <= 0.15 ? 'neither way' : `${lean > 0 ? 'towards' : 'against'} ${side === 'sell' ? 'selling' : 'buying'} it`;
  return `RSI ${Math.round(signal.rsi)}, ${describeBand(signal.band)}. ${describeTrend(signal)} That leans ${way}.${limit}`;
}

function describeBand(band: number): string {
  if (band >= 1) return 'above its upper band';
  if (band >= 0.6) return 'near its upper band';
  if (band <= -1) return 'below its lower band';
  return band <= -0.6 ? 'near its lower band' : 'between its bands';
}

function describeTrend({ trend }: PriceSignal): string {
  if (!trend) return 'Too new for a long trend.';
  const away = Math.round(Math.abs(trend.fromAverage));
  const where = away === 0 ? 'at its 200-day average' : `${away}% ${trend.fromAverage > 0 ? 'above' : 'below'} its 200-day average`;
  return { rise: `In a long rise, ${where}.`, fall: `In a long fall, ${where}.`, neither: `No clear long trend, ${where}.` }[trend.direction];
}

/** Why a share is left out for now. */
export function describeSettling({ percent, date, clearOn }: BigMove): string {
  return `${percent < 0 ? 'Fell' : 'Rose'} ${Math.round(Math.abs(percent))}% on ${formatDate(date)}. Settling until ${formatDate(clearOn)}.`;
}

/** How far a price must be from what the user sold or paid for before it is worth saying. In %. */
const BARGAIN = -20;
const PROFIT = 50;

/** Set against the user's own past prices. It says nothing about what a share is worth, so it never chooses one. */
export function tagOf(side: PlanSide, { share: { sincePaid, sinceSold } }: PlannedTrade): string | null {
  if (side === 'buy') return sinceSold !== null && sinceSold <= BARGAIN ? `Bargain? ${Math.round(-sinceSold)}% below your last sale` : null;
  return sincePaid !== null && sincePaid >= PROFIT ? `Take profits? Up ${Math.round(sincePaid)}% on your average price` : null;
}

function countMonths(months: number): string {
  const count = months < 10 ? Math.floor(months * 2) / 2 : Math.floor(months);
  return `${count} ${count === 1 ? 'month' : 'months'}`;
}
