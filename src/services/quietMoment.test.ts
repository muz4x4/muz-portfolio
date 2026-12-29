import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createQuietMoment, QUIET_FOR } from './quietMoment';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function moment(isWanted: boolean, isAllowed: boolean) {
  const now = { isWanted, isAllowed };
  const run = vi.fn(() => {
    now.isWanted = false;
  });
  return { now, run, quiet: createQuietMoment({ isWanted: () => now.isWanted, isAllowed: () => now.isAllowed, run }) };
}

it('runs at once when nothing is half done, and only once', () => {
  const { run, quiet } = moment(true, true);
  quiet.start();
  vi.advanceTimersByTime(60_000);
  expect(run).toHaveBeenCalledTimes(1);
});

it('waits as long as something is half done, however long that takes', () => {
  const { now, run, quiet } = moment(true, false);
  quiet.start();
  vi.advanceTimersByTime(3_600_000);
  expect(run).not.toHaveBeenCalled();
  now.isAllowed = true;
  vi.advanceTimersByTime(1_000);
  expect(run).toHaveBeenCalledTimes(1);
});

it('runs while the app stays open, once it hasn’t been touched for a while', () => {
  const { now, run, quiet } = moment(false, true);
  quiet.start();
  vi.advanceTimersByTime(600_000);
  quiet.touched();
  now.isWanted = true;
  vi.advanceTimersByTime(QUIET_FOR - 1_000);
  quiet.touched();
  vi.advanceTimersByTime(QUIET_FOR - 1_000);
  expect(run).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1_000);
  expect(run).toHaveBeenCalledTimes(1);
});

it('doesn’t wait when the user has just come back', () => {
  const { now, run, quiet } = moment(false, true);
  quiet.start();
  quiet.touched();
  now.isWanted = true;
  quiet.cameBack();
  expect(run).toHaveBeenCalledTimes(1);
});
