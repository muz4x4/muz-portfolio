import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ProviderError, type SearchResult } from '../providers';
import { lookUpTickers } from './tickerLookup';

const found = (symbol: string, name: string): SearchResult[] => [{ symbol, name, type: 'Common Stock' }];
const search = vi.fn<(text: string) => Promise<SearchResult[]>>();
const onFound = vi.fn();
const start = (names: string[], signal = new AbortController().signal) => lookUpTickers(names, { search }, onFound, signal);

beforeEach(() => {
  vi.useFakeTimers();
  search.mockReset().mockResolvedValue([]);
  onFound.mockReset();
});
afterEach(() => void vi.useRealTimers());

it('sends only the tidied name, one at a time, with a gap', async () => {
  search.mockResolvedValueOnce(found('DEMA', 'Demo One Inc'));
  const end = start(['Demo One Inc', 'Demo Two Corp']);
  await vi.advanceTimersByTimeAsync(1_900);
  expect(search.mock.calls).toEqual([['Demo One']]);
  expect(onFound).toHaveBeenCalledWith('Demo One Inc', found('DEMA', 'Demo One Inc'));
  await vi.advanceTimersByTimeAsync(200);
  expect(search.mock.calls).toEqual([['Demo One'], ['Demo Two']]);
  expect(onFound).toHaveBeenLastCalledWith('Demo Two Corp', []);
  expect(await end).toBe('done');
});

it('waits and asks again when there were too many requests', async () => {
  search.mockRejectedValueOnce(new ProviderError('too-many-requests')).mockResolvedValueOnce(found('DEMA', 'Demo One'));
  const end = start(['Demo One']);
  await vi.advanceTimersByTimeAsync(61_000);
  expect(await end).toBe('done');
  expect(onFound).toHaveBeenCalledTimes(1);
});

it('gives up at the first other failure', async () => {
  search.mockRejectedValue(new ProviderError('unreachable'));
  expect(await start(['Demo One', 'Demo Two'])).toBe('failed');
  expect(search).toHaveBeenCalledTimes(1);
  expect(onFound).not.toHaveBeenCalled();
});

it('asks nothing more once stopped', async () => {
  const stop = new AbortController();
  const end = start(['Demo One', 'Demo Two'], stop.signal);
  await vi.advanceTimersByTimeAsync(100);
  stop.abort();
  await vi.advanceTimersByTimeAsync(5_000);
  await end;
  expect(search).toHaveBeenCalledTimes(1);
});
