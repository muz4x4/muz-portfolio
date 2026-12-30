import { describe, expect, it } from 'vitest';
import { adviseOnCash, areCashGoals, usualMonthlyOut } from './cashAdvice';
import { createInstrument } from './instrument';
import type { PlanShare } from './tradePlan';
import type { Movement } from './types';

const holding = (stretch: number | null): PlanShare => ({
  instrument: createInstrument('stock', 'DEMO1', 'Demo', 'USD'), units: 1000, price: 70, priceHome: 100, sincePaid: null, sinceSold: null, drop: null, jump: null,
  signal: stretch === null ? null : { rsi: 50, band: 0, stretch, trend: null },
});
/** Of $100,000 in shares, wanting 10% in cash, and 5 months of $1,000. */
const GOALS = { percent: 10, monthlyOut: 1000, months: 5 };
const ask = (stretch: number, cash: number, goals = GOALS) => { const advice = adviseOnCash([holding(stretch)], cash, goals); return [advice?.call, Math.round(advice?.amount ?? -1)]; };

describe('the call', () => {
  it('holds while prices are usual, even some way from the goal', () => {
    for (const cash of [5500, 11_000, 30_000]) expect(ask(0, cash)).toEqual(['hold', 0]);
  });
  it('sells when dear, to a quarter over the goal, and big only when cash is well under it', () => {
    expect(ask(0.6, 10_000)).toEqual(['sell', 3750]);
    expect(ask(0.6, 6000)).toEqual(['sell-big', 7250]);
    expect(ask(0.6, 20_000)).toEqual(['hold', 0]);
  });
  it('buys when cheap, down to a quarter under the goal, and big only when cash is well over it', () => {
    expect(ask(-0.6, 10_000)).toEqual(['buy', 1750]);
    expect(ask(-0.6, 30_000)).toEqual(['buy-big', 20_250]);
    expect(ask(-0.6, 7000)).toEqual(['hold', 0]);
  });
  it('tops up cash that is short whatever prices do, but sells less when they are low', () => {
    expect(ask(0, 2000)).toEqual(['sell', 3000]);
    expect(ask(-0.6, 3000)).toEqual(['hold', 0]);
    expect(ask(-0.6, 1000)).toEqual(['sell', 1500]);
    expect(ask(0.6, -500)[0]).toBe('sell-big');
  });
  it('never spends the months to keep', () => {
    expect(ask(-0.6, 30_000, { ...GOALS, months: 28 })).toEqual(['buy-big', 2000]);
    expect(ask(-0.6, 30_000, { ...GOALS, months: 30 })).toEqual(['hold', 0]);
  });
  it('works for someone who takes nothing out', () => {
    expect(adviseOnCash([holding(0)], 0, { ...GOALS, monthlyOut: 0 })).toMatchObject({ call: 'hold', isShort: false, monthsLeft: null });
  });
  it('waits while the shares it would sell or buy are settling', () => {
    const move = { percent: 9, date: '2026-06-11', clearOn: '2026-06-15' };
    expect(adviseOnCash([{ ...holding(0), drop: move }], 1000, GOALS)).toMatchObject({ call: 'hold', isShort: true, isWaiting: true });
    expect(adviseOnCash([{ ...holding(-0.6), jump: move }], 30_000, GOALS)).toMatchObject({ call: 'hold', isWaiting: true });
    expect(adviseOnCash([{ ...holding(-0.6), drop: move }], 30_000, GOALS)).toMatchObject({ call: 'buy-big', isWaiting: false });
  });
  it('says nothing when most of the shares have no history', () => {
    expect(adviseOnCash([], 1000, GOALS)).toBeNull();
    expect(adviseOnCash([holding(1), holding(null)], 1000, GOALS)).toBeNull();
  });
});

it('finds what usually goes out in a month, from the last three', () => {
  const out = (date: string, amount: number): Movement => ({ id: date, kind: 'money-out', amount: -amount, date, note: null, reference: null, source: 'typed', enteredAt: 1 });
  expect(usualMonthlyOut([out('2026-01-05', 9000), out('2026-04-05', 300), out('2026-05-05', 300), out('2026-06-05', 300)], '2026-06-20')).toBe(300);
  expect(usualMonthlyOut([], '2026-06-20')).toBeNull();
});

it('accepts only goals that make sense', () => {
  expect(areCashGoals(GOALS)).toBe(true);
  for (const bad of [null, 5, {}, { ...GOALS, percent: 101 }, { ...GOALS, months: -1 }, { ...GOALS, monthlyOut: '5' }, { ...GOALS, monthlyOut: NaN }]) expect(areCashGoals(bad)).toBe(false);
});
