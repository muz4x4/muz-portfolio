import { expect, it } from 'vitest';
import { landingIndex, limitOffset, shiftOf } from './reorder';

const EVEN = { heights: [60, 60, 60, 60], from: 1 };
const UNEVEN = { heights: [60, 100, 40], from: 0 };

it('moves a row on once it covers half of the next one', () => {
  expect([0, 29, 30, 89, 90].map((offset) => landingIndex(EVEN, offset))).toEqual([1, 1, 2, 2, 3]);
  expect([-29, -30].map((offset) => landingIndex(EVEN, offset))).toEqual([1, 0]);
  expect([49, 50, 119, 120].map((offset) => landingIndex(UNEVEN, offset))).toEqual([0, 1, 1, 2]);
});
it('never lands or drags outside the list', () => {
  expect([-900, 900].map((offset) => landingIndex(EVEN, offset))).toEqual([0, 3]);
  expect([-900, 15, 900].map((offset) => limitOffset(EVEN, offset))).toEqual([-60, 15, 120]);
});
it('closes the gap the dragged row left and opens one where it lands', () => {
  expect([0, 1, 2, 3].map((index) => shiftOf(EVEN, 3, index))).toEqual([0, 120, -60, -60]);
  expect([0, 1, 2, 3].map((index) => shiftOf(EVEN, 0, index))).toEqual([60, -60, 0, 0]);
  expect([0, 1, 2, 3].map((index) => shiftOf(EVEN, 1, index))).toEqual([0, 0, 0, 0]);
  expect([0, 1, 2].map((index) => shiftOf(UNEVEN, 2, index))).toEqual([140, -60, -60]);
});
