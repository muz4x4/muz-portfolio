import { expect, it } from 'vitest';
import { readSignal } from './priceSignal';

const climb = Array.from({ length: 260 }, (_, day) => 100 + day * 0.5);

it('is overbought after a jump and oversold after a drop', () => {
  const calm = Array.from({ length: 260 }, (_, day) => 100 + (day % 2));
  const jump = readSignal([...calm, 104, 108, 112]);
  const drop = readSignal([...calm, 96, 92, 88]);
  expect(jump?.stretch).toBe(1);
  expect(jump?.rsi).toBeGreaterThan(70);
  expect(jump?.band).toBeGreaterThan(1);
  expect(drop?.stretch).toBe(-1);
  expect(readSignal(calm)?.stretch).toBeCloseTo(0, 0);
});

it('calls a long rise or fall only when the price and its 200-day average agree', () => {
  expect(readSignal(climb)?.trend?.direction).toBe('rise');
  expect(readSignal(climb.toReversed())?.trend?.direction).toBe('fall');
  // A sharp drop in a long rise: under the average, which still climbs.
  expect(readSignal([...climb, 150])?.trend).toMatchObject({ direction: 'neither' });
  expect(readSignal([...climb, 150])?.trend?.fromAverage).toBeLessThan(0);
});

it('says nothing it has too few days for', () => {
  expect(readSignal([])).toBeNull();
  expect(readSignal(climb.slice(0, 19))).toBeNull();
  expect(readSignal(climb.slice(0, 219))?.trend).toBeNull();
  expect(readSignal(Array.from({ length: 30 }, () => 5))).toEqual({ rsi: 50, band: 0, stretch: 0, trend: null });
});
