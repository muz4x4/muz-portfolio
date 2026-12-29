import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createRateLimiter, raise } from './rateLimiter';
import type { Turn } from './turn';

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

it('lets what is on the screen go first, and carries on after a failure', async () => {
  const limited = createRateLimiter(1, 1_000);
  const done: string[] = [];
  const failed = limited(async () => { throw new Error('no'); }).catch(() => done.push('failed'));
  void limited(async () => void done.push('last'));
  void limited(async () => void done.push('now'), { urgency: 'now' });
  await vi.advanceTimersByTimeAsync(3_000);
  await failed;
  expect(done).toEqual(['failed', 'now', 'last']);
});

it('leaves room for a graph that is opened, whatever else is waiting', async () => {
  const limited = createRateLimiter(4, 60_000, 2);
  const done: string[] = [];
  for (const name of ['behind 1', 'behind 2', 'behind 3']) void limited(async () => void done.push(name));
  await vi.advanceTimersByTimeAsync(0);
  expect(done).toEqual(['behind 1', 'behind 2']);
  void limited(async () => void done.push('total'), { urgency: 'next' });
  void limited(async () => void done.push('stock'), { urgency: 'now' });
  void limited(async () => void done.push('total, more'), { urgency: 'next' });
  await vi.advanceTimersByTimeAsync(0);
  expect(done.slice(2)).toEqual(['total', 'stock']);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(done.slice(4)).toEqual(['total, more', 'behind 3']);
});

it('moves a waiting request forward once someone needs it', async () => {
  const limited = createRateLimiter(3, 60_000, 1);
  const done: string[] = [];
  const turn: Turn = { urgency: 'last' };
  for (const name of ['1', '2', '3']) void limited(async () => void done.push(name));
  void limited(async () => void done.push('opened'), turn);
  raise(turn, 'now');
  await vi.advanceTimersByTimeAsync(0);
  expect(done).toEqual(['1', '2', 'opened']);
});
