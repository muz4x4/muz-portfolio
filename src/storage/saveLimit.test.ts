import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createSaveLimit, StuckSaveError } from './saveLimit';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it('gives what a save gives, or why it failed', async () => {
  const limit = createSaveLimit();
  expect(await limit(async () => 5)).toBe(5);
  await expect(limit(async () => { throw new Error('full'); })).rejects.toThrow('full');
  expect(vi.getTimerCount()).toBe(0);
});

it('stops waiting for a save that never ends, and lets no other queue behind it until it does', async () => {
  const limit = createSaveLimit();
  let end = () => {};
  const waiting = limit(() => new Promise<void>((resolve) => (end = resolve)));
  const failed = expect(waiting).rejects.toThrow(StuckSaveError);
  await vi.advanceTimersByTimeAsync(15_000);
  await failed;

  const next = vi.fn(async () => 1);
  await expect(limit(next)).rejects.toThrow(StuckSaveError);
  expect(next).not.toHaveBeenCalled();

  end();
  await vi.advanceTimersByTimeAsync(0);
  expect(await limit(next)).toBe(1);
});

it('waits for a slow save', async () => {
  const slow = createSaveLimit()(() => new Promise((resolve) => setTimeout(() => resolve('done'), 14_000)));
  await vi.advanceTimersByTimeAsync(14_000);
  expect(await slow).toBe('done');
});
