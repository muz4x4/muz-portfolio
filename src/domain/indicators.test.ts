import { describe, expect, it } from 'vitest';
import { averageAndSpread, bollingerBands, movingAverage, relativeStrength } from './indicators';

describe('movingAverage', () => {
  it('starts once there are enough days', () => {
    expect(movingAverage([1, 2, 3, 4, 8], 3)).toEqual([null, null, 2, 3, 5]);
  });
  it('is empty when there are never enough', () => expect(movingAverage([1, 2], 3)).toEqual([null, null]));
  it('does not drift over years of prices', () => {
    const values = Array.from({ length: 5000 }, (_, day) => 100 + (day % 7) * 0.1);
    expect(movingAverage(values, 7).at(-1)).toBeCloseTo(100.3, 9);
  });
});

describe('averageAndSpread', () => {
  // The textbook set: average 5, population standard deviation 2.
  it('uses the population standard deviation', () => expect(averageAndSpread([2, 4, 4, 4, 5, 5, 7, 9])).toEqual({ average: 5, deviation: 2 }));
  it('has nothing to say about no values', () => expect(averageAndSpread([])).toBeNull());
});

describe('bollingerBands', () => {
  it('sits two standard deviations either side of the average', () => {
    const bands = bollingerBands([2, 4, 4, 4, 5, 5, 7, 9], 8, 2);
    expect(bands.slice(0, 7).every((band) => band === null)).toBe(true);
    expect(bands[7]).toEqual({ middle: 5, upper: 9, lower: 1 });
  });
  it('closes up when the price does not move', () => expect(bollingerBands([3, 3, 3], 3, 2)[2]).toEqual({ middle: 3, upper: 3, lower: 3 }));
});

describe('relativeStrength', () => {
  // Changes: +2, −1, then +2. First averages: gain 1, loss 0.5. Smoothed: gain 1.5, loss 0.25.
  it('smooths the way Wilder did', () => {
    const [first, second, third, fourth] = relativeStrength([10, 12, 11, 13], 2);
    expect([first, second]).toEqual([null, null]);
    expect(third).toBeCloseTo(100 - 100 / 3, 10);
    expect(fourth).toBeCloseTo(100 - 100 / 7, 10);
  });
  it('is 100 when it only rises, 0 when it only falls and 50 when it does not move', () => {
    expect(relativeStrength([1, 2, 3], 2)[2]).toBe(100);
    expect(relativeStrength([3, 2, 1], 2)[2]).toBe(0);
    expect(relativeStrength([2, 2, 2], 2)[2]).toBe(50);
  });
  it('needs one more price than its length', () => expect(relativeStrength([1, 2], 2)).toEqual([null, null]));
});
