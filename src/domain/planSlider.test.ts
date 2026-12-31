import { expect, it } from 'vitest';
import { amountAt, amountNow, SLIDER_END, sliderPosition, stepFrom, type SliderChoice } from './planSlider';

const limits = { sell: 412_345.67, buy: 23_456.78 };

it('is nothing in the middle and everything at each end', () => {
  expect(amountAt(0, limits).amount).toBe(0);
  expect(amountAt(-SLIDER_END, limits)).toEqual({ side: 'sell', amount: limits.sell, isAll: true });
  expect(amountAt(SLIDER_END, limits)).toEqual({ side: 'buy', amount: limits.buy, isAll: true });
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

it('steps by $500, both ways and across the middle, for any size of portfolio', () => {
  const signed = ({ side, amount }: SliderChoice) => (side === 'sell' ? -amount : amount);
  for (const sell of [3000, 40_000, 412_345]) {
    const own = { sell, buy: 3200 };
    let choice: SliderChoice = { side: 'sell', amount: sell, isAll: true };
    for (const direction of [1, -1] as const) {
      const end = direction > 0 ? 3200 : -sell;
      while (signed(choice) !== end) {
        const next = stepFrom(choice, direction, own);
        const moved = (signed(next) - signed(choice)) * direction;
        expect(moved).toBeGreaterThan(0);
        expect(moved).toBeLessThanOrEqual(500);
        if (!next.isAll) expect(next.amount % 500).toBe(0);
        choice = next;
      }
      expect(choice.isAll).toBe(true);
    }
  }
});

it('steps from a typed amount to the round one beside it, and never past what there is', () => {
  expect(stepFrom({ side: 'sell', amount: 10_250 }, -1, limits)).toEqual({ side: 'sell', amount: 10_500 });
  expect(stepFrom({ side: 'sell', amount: 10_250 }, 1, limits)).toEqual({ side: 'sell', amount: 10_000 });
  expect(stepFrom({ side: 'sell', amount: 500 }, 1, limits).amount).toBe(0);
  expect(stepFrom({ side: 'sell', amount: 0 }, 1, { sell: 5000, buy: 0 }).amount).toBe(0);
});

it('keeps a choice when prices or cash move, as far as they allow', () => {
  expect(amountNow({ side: 'buy', amount: 10_000 }, limits)).toBe(10_000);
  expect(amountNow({ side: 'buy', amount: 10_000 }, { sell: 1, buy: 4000 })).toBe(4000);
  expect(amountNow({ side: 'sell', amount: 5, isAll: true }, limits)).toBe(limits.sell);
});
