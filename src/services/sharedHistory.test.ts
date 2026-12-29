import { expect, it } from 'vitest';
import { createMemoryHistoryCache, type SavedSeries } from '../storage';
import { createSharedHistory } from './sharedHistory';

const now = new Date(2026, 0, 10, 9).getTime();
const on = (checkedOn: string): SavedSeries => ({ series: { currency: 'USD', closes: [] }, checkedOn });

it('takes only what is newer, and nothing from a clock that is far ahead', async () => {
  const cache = createMemoryHistoryCache();
  await cache.putSeries('a', on('2026-01-08'));
  await cache.putSeries('b', on('2026-01-08'));
  const shared = createSharedHistory(cache, () => true, () => now);
  await shared.take({ a: on('2026-01-07'), b: on('2026-01-09'), c: on('2026-01-01'), d: on('2099-01-01') });
  expect(await shared.dates()).toEqual({ a: '2026-01-08', b: '2026-01-09', c: '2026-01-01' });
});

it('shares only what is in use', async () => {
  const shared = createSharedHistory(createMemoryHistoryCache(), (id) => id === 'a', () => now);
  await shared.cache.putSeries('a', on('2026-01-08'));
  await shared.cache.putSeries('sold', on('2026-01-08'));
  expect(Object.keys(await shared.dates())).toEqual(['a']);
  expect(Object.keys(await shared.all())).toEqual(['a']);
  expect(shared.isSettled()).toBe(false);
});
