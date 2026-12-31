import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createMemorySettings } from '../storage';
import { createChoices } from './choices';
import { createPlannedAmount } from './plannedAmount';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

async function device(settings = createMemorySettings()) {
  let time = 100;
  const choices = await createChoices(settings, () => (time += 1));
  return { settings, choices, planned: createPlannedAmount(choices) };
}

it('is still there next time, saved once after a drag through many amounts', async () => {
  const { settings, choices, planned } = await device();
  expect(planned.get()).toEqual({ side: 'sell', amount: 0 });
  let saves = 0;
  choices.subscribe(() => { saves += 1; });
  for (let amount = 500; amount <= 10_000; amount += 100) planned.drag({ side: 'sell', amount });
  expect(planned.get().amount).toBe(10_000);
  expect(saves).toBe(0);
  await vi.runAllTimersAsync();
  expect(saves).toBe(1);
  expect((await device(settings)).planned.get()).toEqual({ side: 'sell', amount: 10_000 });
});

it('keeps an amount saved by 0.36.0, and starts at nothing when it is damaged', async () => {
  expect((await device(createMemorySettings({ plannedAmount: { side: 'buy', amount: 700 } }))).planned.get().amount).toBe(700);
  for (const bad of [5, {}, { side: 'hold', amount: 500 }, { side: 'buy', amount: -1 }, { side: 'buy', amount: NaN }]) {
    expect((await device(createMemorySettings({ plannedAmount: bad as never }))).planned.get().amount).toBe(0);
  }
});

it('ends the same on two devices that changed it while apart, with the later one', async () => {
  const [phone, pad] = [await device(), await device()];
  phone.planned.change({ side: 'sell', amount: 5000 });
  pad.planned.change({ side: 'buy', amount: 900 });
  pad.planned.change({ side: 'buy', amount: 1000 });
  await phone.choices.merge(pad.choices.records());
  await pad.choices.merge(phone.choices.records());
  expect(phone.planned.get()).toEqual({ side: 'buy', amount: 1000 });
  expect(pad.planned.get()).toEqual(phone.planned.get());
});

it('takes in another device’s amount, but never over one being chosen here', async () => {
  const [phone, pad] = [await device(), await device()];
  pad.planned.change({ side: 'buy', amount: 1000 });
  phone.planned.drag({ side: 'sell', amount: 5000 });
  await phone.choices.merge(pad.choices.records());
  expect(phone.planned.get().amount).toBe(5000);
  phone.planned.flush();
  await pad.choices.merge(phone.choices.records());
  expect(pad.planned.get()).toEqual({ side: 'sell', amount: 5000 });
});

it('saves a typed amount at once, even in the middle of a drag', async () => {
  const { choices, planned } = await device();
  planned.drag({ side: 'sell', amount: 500 });
  planned.change({ side: 'buy', amount: 700 });
  expect(choices.get().plannedAmount).toEqual({ side: 'buy', amount: 700 });
  await vi.runAllTimersAsync();
  expect(choices.get().plannedAmount).toEqual({ side: 'buy', amount: 700 });
});
