import { expect, it, vi } from 'vitest';
import { OTHER_INDICATORS, type Instrument } from '../domain';
import { ProviderError } from '../providers';
import { createPlanCheck } from './planCheck';

const ids = OTHER_INDICATORS.map(({ instrument }) => instrument.id);

it('asks about each indicator once, and keeps those in the plan apart from the rest', async () => {
  const ask = vi.fn(async ({ id }: Instrument) => id === ids[1]);
  const check = createPlanCheck(ask, 0);
  await Promise.all([check.start(), check.start()]);
  await check.start();
  expect(ask).toHaveBeenCalledTimes(check.size);
  expect(check.state.get()).toEqual({ stage: 'finished', found: [ids[1]], lacking: ids.filter((id) => id !== ids[1]) });
});

it('stops at a failure, and goes on from there without asking anything twice', async () => {
  const ask = vi.fn(async (_indicator: Instrument) => true).mockResolvedValueOnce(true).mockRejectedValueOnce(new ProviderError('too-many-requests'));
  const check = createPlanCheck(ask, 0);
  await check.start();
  expect(ask).toHaveBeenCalledTimes(2);
  expect(check.state.get()).toEqual({ stage: 'failed', found: [ids[0]], lacking: [] });
  await check.start();
  expect(ask).toHaveBeenCalledTimes(check.size + 1);
  expect(check.state.get()).toMatchObject({ stage: 'finished', found: ids });
});
