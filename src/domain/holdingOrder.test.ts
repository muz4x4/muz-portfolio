import { expect, it } from 'vitest';
import { nextHoldingOrder, orderHoldings, readHoldingOrder, readHoldingView } from './holdingOrder';
import type { Holding } from './portfolioSummary';

const holding = (symbol: string, value: number | null, gain: number | null) =>
  ({ instrument: { symbol }, value, gain: gain === null ? null : { amount: gain } }) as Holding;
/** As `summarise` gives them: largest value first, and one without a price last. */
const holdings = [holding('DEMO10', 900, -50), holding('DEMO2', 500, 20), holding('DEMO3', 400, null), holding('DEMO1', 300, 20), holding('DEMO4', null, null)];
const symbols = (order: Parameters<typeof orderHoldings>[1]) => orderHoldings(holdings, order).map(({ instrument }) => instrument.symbol);

it('keeps the largest value first', () => {
  expect(symbols('value')).toEqual(['DEMO10', 'DEMO2', 'DEMO3', 'DEMO1', 'DEMO4']);
});

it('puts the biggest profit first and the biggest loss last, then those not known', () => {
  expect(symbols('profit')).toEqual(['DEMO2', 'DEMO1', 'DEMO10', 'DEMO3', 'DEMO4']);
});

it('lists tickers from A to Z, with numbers in counting order', () => {
  expect(symbols('name')).toEqual(['DEMO1', 'DEMO2', 'DEMO3', 'DEMO4', 'DEMO10']);
});

it('leaves the summary’s own list alone', () => {
  symbols('profit');
  symbols('name');
  expect(holdings.map(({ instrument }) => instrument.symbol)).toEqual(['DEMO10', 'DEMO2', 'DEMO3', 'DEMO1', 'DEMO4']);
});

it('moves through every order and back to the start', () => {
  expect((['value', 'profit', 'name'] as const).map(nextHoldingOrder)).toEqual(['profit', 'name', 'value']);
});

it('reads back a saved view, or what was chosen before there were three', () => {
  expect(readHoldingView('held', true)).toBe('held');
  expect([readHoldingView(undefined, true), readHoldingView(undefined, false), readHoldingView('size')]).toEqual(['price', 'value', 'value']);
});

it('reads back a saved order, and goes by value when there is none it knows', () => {
  expect(['name', undefined, 'size'].map(readHoldingOrder)).toEqual(['name', 'value', 'value']);
});
