import { expect, it } from 'vitest';
import { amountAt, SLIDER_END, sliderPosition, stepFrom } from './planSlider';

const limits = { sell: 412_345.67, buy: 23_456.78 };

it('is nothing in the middle and everything at each end', () => {
  expect(amountAt(0, limits).amount).toBe(0);
  expect(amountAt(-SLIDER_END, limits)).toEqual({ side: 'sell', amount: limits.sell });
  expect(amountAt(SLIDER_END, limits)).toEqual({ side: 'buy', amount: limits.buy });
  expect(amountAt(SLIDER_END, { sell: 1000, buy: 0 }).amount).toBe(0);
  expect(amountAt(-SLIDER_END, { sell: 499, buy: 0 }).amount).toBe(0);
});

it('never falls as it moves out, and leaves room for small amounts', () => {
  let last = 0;
  for (let position = 0; position >= -SLIDER_END; position -= 1) {
    const { amount } = amountAt(position, limits);
    expect(amount).toBeGreaterThanOrEqual(last);
    last = amount;
  }
  expect(amountAt(-SLIDER_END / 4, limits).amount).toBeLessThan(10_000);
});

it('puts an amount where the slider gives it back', () => {
  for (const amount of [500, 1000, 4900, 10_000, 49_500, 150_000, 400_000]) expect(amountAt(sliderPosition({ side: 'sell', amount }, limits), limits)).toEqual({ side: 'sell', amount });
});

it('steps through every amount, both ways and across the middle, for any size of portfolio', () => {
  for (const sell of [3000, 40_000, 412_345, 2_000_000]) {
    const own = { sell, buy: 3000 };
    let position = -SLIDER_END;
    let before = -sell;
    let steps = 0;
    while (position < SLIDER_END) {
      position = stepFrom(amountAt(position, own), 1, own);
      const { side, amount } = amountAt(position, own);
      const signed = side === 'sell' ? -amount : amount;
      expect(signed).toBeGreaterThan(before);
      before = signed;
      steps += 1;
      expect(steps).toBeLessThan(700);
    }
    expect(before).toBe(3000);
    while (position > -SLIDER_END) {
      position = stepFrom(amountAt(position, own), -1, own);
      const { side, amount } = amountAt(position, own);
      expect(side === 'sell' ? -amount : amount).toBeLessThan(before);
      before = side === 'sell' ? -amount : amount;
    }
  }
});
