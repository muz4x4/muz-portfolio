import { expect, it } from 'vitest';
import { createIndicator, createInstrument } from './instrument';
import { FREE_INDICATORS, matchIndicators, nameOf } from './knownIndicators';

it('names a known indicator the same however it was added, and leaves every other name alone', () => {
  expect(nameOf(createIndicator('ixic'))).toBe('Nasdaq Composite');
  expect(nameOf(createIndicator('DJI', 'Dow Jones Industrial Average'))).toBe('Dow Jones');
  expect(nameOf(createIndicator('DEMO9'))).toBe('^DEMO9');
  expect(nameOf(createInstrument('stock', 'IXIC', '', 'USD'))).toBe('IXIC');
});

it('finds one by symbol, name or what it means', () => {
  for (const text of ['^IXIC', 'nasdaq', 'technology']) expect(matchIndicators(text).map(({ instrument }) => instrument.symbol)).toEqual(['^IXIC']);
});

it('offers each of the nine once', () => {
  expect(new Set(FREE_INDICATORS.map(({ instrument }) => instrument.id)).size).toBe(9);
});
