import { expect, it } from 'vitest';
import { createIndicator, createInstrument } from './instrument';
import { FREE_INDICATORS, matchIndicators, nameOf, OTHER_INDICATORS } from './knownIndicators';

it('names an indicator that was added by its symbol, and leaves every other name alone', () => {
  expect(nameOf(createIndicator('ixic'))).toBe('Nasdaq Composite');
  expect(nameOf(createIndicator('IXIC', 'My own name'))).toBe('My own name');
  expect(nameOf(createIndicator('DEMO9'))).toBe('^DEMO9');
  expect(nameOf(createInstrument('stock', 'IXIC', '', 'USD'))).toBe('IXIC');
});

it('finds one by symbol, name or what it means', () => {
  for (const text of ['^IXIC', 'nasdaq', 'technology']) expect(matchIndicators(FREE_INDICATORS, text).map(({ instrument }) => instrument.symbol)).toEqual(['^IXIC']);
});

it('offers each indicator once', () => {
  const ids = [...FREE_INDICATORS, ...OTHER_INDICATORS].map(({ instrument }) => instrument.id);
  expect(new Set(ids).size).toBe(ids.length);
});
