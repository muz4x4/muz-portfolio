import { expect, it } from 'vitest';
import { createMemorySettings } from '../storage';
import { openPlannedAmount } from './plannedAmount';

const settle = () => new Promise((resolve) => { setTimeout(resolve); });

it('is still there next time, after a drag through many amounts', async () => {
  const settings = createMemorySettings();
  let writes = 0;
  const slow = { ...settings, set: async (...change: Parameters<typeof settings.set>) => { writes += 1; await settle(); await settings.set(...change); } };
  const planned = await openPlannedAmount(slow);
  expect(planned.get()).toEqual({ side: 'sell', amount: 0 });
  for (let amount = 500; amount <= 10_000; amount += 100) planned.change({ side: 'sell', amount });
  await settle(); await settle(); await settle();
  expect(writes).toBe(2);
  expect((await openPlannedAmount(settings)).get()).toEqual({ side: 'sell', amount: 10_000 });
});

it('starts at nothing when what was saved is damaged, and says when it can’t save', async () => {
  for (const bad of [null, 5, {}, { side: 'hold', amount: 500 }, { side: 'buy', amount: -1 }, { side: 'buy', amount: NaN }]) {
    expect((await openPlannedAmount(createMemorySettings({ plannedAmount: bad as never }))).get().amount).toBe(0);
  }
  let told = 0;
  const full = { ...createMemorySettings(), set: () => Promise.reject(new Error('Full')) };
  const planned = await openPlannedAmount(full, () => { told += 1; });
  planned.change({ side: 'buy', amount: 500 });
  await settle();
  expect(told).toBe(1);
  expect(planned.get().amount).toBe(500);
});
