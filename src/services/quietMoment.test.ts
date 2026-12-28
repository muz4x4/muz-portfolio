import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createQuietMoment } from './quietMoment';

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

it('waits for a sync to end', () => {
  const { now, run, quiet } = moment(true, false);
  quiet.start();
  vi.advanceTimersByTime(3_000);
  expect(run).not.toHaveBeenCalled();
  now.isAllowed = true;
  vi.advanceTimersByTime(1_000);
  expect(run).toHaveBeenCalledTimes(1);
});

it('leaves the user alone once they touch the app, until it next comes back', () => {
  const { now, run, quiet } = moment(true, false);
  quiet.start();
  vi.advanceTimersByTime(1_000);
  quiet.stop();
  now.isAllowed = true;
  vi.advanceTimersByTime(60_000);
  expect(run).not.toHaveBeenCalled();
  quiet.start();
  expect(run).toHaveBeenCalledTimes(1);
});

it('gives up after a while, so it never surprises someone who is only reading', () => {
  const { now, run, quiet } = moment(false, true);
  quiet.start();
  vi.advanceTimersByTime(20_000);
  now.isWanted = true;
  vi.advanceTimersByTime(60_000);
  expect(run).not.toHaveBeenCalled();
});
