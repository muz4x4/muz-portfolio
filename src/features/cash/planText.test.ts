import { expect, it } from 'vitest';
import { createInstrument, type CashAdvice, type PlannedTrade, type PriceSignal } from '../../domain';
import { describeAdvice, describePart, describeTrade, tagOf } from './planText';

const goals = { percent: 10, monthlyOut: 1000, months: 6 };
const advice: CashAdvice = { call: 'hold', amount: 0, mood: 'usual', isShort: false, isWaiting: false, cashPercent: 8.4, monthsLeft: 7.7, falling: 0, rising: 0.6 };
const trade = (signal: PriceSignal | null, more: Partial<PlannedTrade['share']> = {}, isLimited = false): PlannedTrade => ({
  units: 5, totalHome: 500, isLimited,
  share: { instrument: createInstrument('stock', 'DEMO1', 'Demo', 'USD'), units: 50, price: 70, priceHome: 100, value: 5000, weight: 5000, lean: 0, signal, sincePaid: null, sinceSold: null, drop: null, jump: null, ...more },
});

it('says where cash and prices stand, and what the rules make of it', () => {
  expect(describeAdvice(advice, goals, false)).toBe('Cash is 8% of your shares and cash, enough for 7.5 months of what you take out. You like about 10%. Your shares are neither overbought nor oversold as a group. Most of their value is in a long rise. So your rules would live off the cash for now.');
  expect(describeAdvice({ ...advice, call: 'sell', amount: 3000, isShort: true }, goals, false)).toContain('under the 6 months you want to keep, so your rules would raise $3,000.');
  expect(describeAdvice({ ...advice, call: 'buy', amount: 3000, mood: 'cheap', monthsLeft: null }, { ...goals, monthlyOut: 0 }, false)).toMatch(/^Cash is 8% of your shares and cash\. .*Your rules would buy back up to \$3,000\.$/);
  expect(describeAdvice({ ...advice, call: 'sell-big', amount: 3000, mood: 'dear' }, goals, true)).not.toContain('3,000');
});

it('gives the reason for a share, in the same words as its chart', () => {
  const dear: PriceSignal = { rsi: 78.4, band: 1.2, stretch: 1, trend: { direction: 'rise', fromAverage: 12.3 } };
  expect(describeTrade('sell', trade(dear))).toBe('RSI 78, above its upper band. In a long rise, 12% above its 200-day average. That leans neither way.');
  expect(describeTrade('buy', trade({ ...dear, band: -0.7, trend: null }, { lean: 0.5 }, true))).toBe('RSI 78, near its lower band. Too new for a long trend. That leans towards buying it. Held to 25% of your holding.');
  expect(describeTrade('sell', trade(null))).toBe('Too little price history to judge, so it leans neither way.');
  expect(describeTrade('buy', trade(null, { units: 8 }, true))).not.toContain('Held to');
});

it('sets a trade against the holding, without rounding some to none or most to all', () => {
  expect(describePart('sell', trade(null), false)).toBe('10% of your $5,000 holding');
  expect(describePart('buy', trade(null, { units: 4, value: 400 }), false)).toBe('Adds 125% to your $400 holding');
  expect(describePart('sell', trade(null, { units: 5 }), false)).toMatch(/^100% /);
  expect(describePart('sell', trade(null, { units: 5.01 }), false)).toMatch(/^99% /);
  expect(describePart('buy', trade(null, { units: 5000 }), false)).toMatch(/^Adds under 1% /);
  expect(describePart('sell', trade(null), true)).not.toContain('5,000');
});

it('marks a bargain only when buying, and a large rise only when selling', () => {
  const past = trade(null, { sinceSold: -38, sincePaid: 140 });
  expect(tagOf('buy', past)).toBe('Bargain? 38% below your last sale');
  expect(tagOf('sell', past)).toBe('Take profits? Up 140% on your average price');
  expect(tagOf('buy', trade(null, { sinceSold: -10 }))).toBeNull();
  expect(tagOf('sell', trade(null, { sincePaid: 49 }))).toBeNull();
});
