// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { onReturn } from './freshOpening';

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it('counts coming back after half an hour as a fresh opening, but not after a moment away', () => {
  vi.useFakeTimers();
  const hidden = vi.spyOn(document, 'hidden', 'get');
  const turn = (isHidden: boolean) => { hidden.mockReturnValue(isHidden); document.dispatchEvent(new Event('visibilitychange')); };
  const run = vi.fn();
  onReturn(run);
  turn(true);
  vi.advanceTimersByTime(29 * 60_000);
  turn(false);
  expect(run).not.toHaveBeenCalled();
  turn(true);
  vi.advanceTimersByTime(30 * 60_000);
  expect(run).not.toHaveBeenCalled();
  turn(false);
  expect(run).toHaveBeenCalledTimes(1);
});
