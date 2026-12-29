import { describe, expect, it } from 'vitest';
import { fitLabels, highAndLow, isNear, widenToNear } from './chartLayout';

describe('highAndLow', () => {
  it('finds both across every line', () => {
    const points = [3, 1, 4, 2].map((price, time) => ({ time, price }));
    expect(highAndLow(points)).toEqual({ high: { time: 2, price: 4 }, low: { time: 1, price: 1 } });
  });
  it('has none for fewer than two points', () => expect(highAndLow([{ time: 1, price: 1 }])).toBeNull());
});

describe('fitLabels', () => {
  const texts = (flows: { x: number; text: string }[], width = 400) => fitLabels(flows, width).map(({ text }) => text);
  it('keeps every label that has room', () => expect(texts([{ x: 10, text: '+$5K' }, { x: 100, text: '+$6K' }])).toEqual(['+$5K', '+$6K']));
  it('keeps the larger of two that would overlap, and both lines', () => {
    expect(texts([{ x: 10, text: '+$5K' }, { x: 20, text: '+$125K' }])).toEqual(['', '+$125K']);
  });
  it('allows for labels that turn left at the edge', () => {
    expect(texts([{ x: 360, text: '+$5K' }, { x: 398, text: '+$125K' }])).toEqual(['', '+$125K']);
  });
});

describe('isNear', () => {
  it('allows half the height of the prices on either side', () => {
    expect([89, 90, 130, 131].map((value) => isNear(value, 100, 120))).toEqual([false, true, true, false]);
  });
});

describe('widenToNear', () => {
  it('takes in what is near and leaves out what would squash the line', () => {
    expect(widenToNear({ minValue: 100, maxValue: 120 }, [85, 125, 79, 141])).toEqual({ minValue: 85, maxValue: 125 });
  });
  it('changes nothing with nothing to add', () => expect(widenToNear({ minValue: 1, maxValue: 2 }, [])).toEqual({ minValue: 1, maxValue: 2 }));
});
