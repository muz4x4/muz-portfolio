import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createRateLimiter } from './rateLimiter';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it('runs up to the limit at once and queues the rest in order', async () => {
  const limited = createRateLimiter(2, 60_000);
  const done: number[] = [];
  for (const n of [1, 2, 3, 4, 5]) void limited(async () => void done.push(n));
  await vi.advanceTimersByTimeAsync(0);
  expect(done).toEqual([1, 2]);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(done).toEqual([1, 2, 3, 4]);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(done).toEqual([1, 2, 3, 4, 5]);
});

it('lets an urgent request go first, and carries on after a failure', async () => {
  const limited = createRateLimiter(1, 1_000);
  const done: string[] = [];
  const failed = limited(async () => { throw new Error('no'); }).catch(() => done.push('failed'));
  void limited(async () => void done.push('normal'));
  void limited(async () => void done.push('urgent'), 'urgent');
  await vi.advanceTimersByTimeAsync(3_000);
  await failed;
  expect(done).toEqual(['failed', 'urgent', 'normal']);
});
