import { expect, it } from 'vitest';
import type { Quote } from '../domain';
import { createMemoryHistoryCache } from '../storage';
import { createPriceSamples } from './priceSamples';

const MINUTE = 60_000;
const start = Date.parse('2026-01-05T21:00:00Z');
const quote = (price: number, extended: Quote['extended']): Quote => ({ price, time: start, previousClose: 1, delivery: 'live', extended });

it('keeps one price for each five minutes, the latest', async () => {
  const cache = createMemoryHistoryCache();
  const samples = createPriceSamples(cache, () => start + 20 * MINUTE);
  await samples.load(['a']);
  samples.record('a', quote(10, null));
  samples.record('a', quote(10, { price: 11, time: start + 6 * MINUTE, session: 'after-hours' }));
  samples.record('a', quote(10, { price: 12, time: start + 7 * MINUTE, session: 'after-hours' }));
  samples.record('a', quote(10, { price: 13, time: start + 11 * MINUTE, session: 'after-hours' }));
  expect(samples.of('a').map((p) => p.price)).toEqual([10, 12, 13]);
  await samples.save();
  const again = createPriceSamples(cache, () => start + 20 * MINUTE);
  await again.load(['a']);
  expect(again.of('a')).toHaveLength(3);
});

it('drops samples older than a long weekend', async () => {
  const cache = createMemoryHistoryCache();
  await cache.putSamples('a', { points: [{ time: start, price: 1 }], savedAt: start });
  const samples = createPriceSamples(cache, () => start + 5 * 24 * 60 * MINUTE);
  await samples.load(['a']);
  expect(samples.of('a')).toEqual([]);
});

it('keeps the last four hours ten seconds apart, in memory only', () => {
  const samples = createPriceSamples(createMemoryHistoryCache(), () => start);
  const see = (seconds: number, price: number) => samples.record('a', { ...quote(price, null), time: start + seconds * 1000 });
  see(0, 1);
  see(4, 2);
  see(12, 3);
  see(11, 9); // Late, so it's left out.
  expect(samples.recent('a').map((p) => p.price)).toEqual([2, 3]);
  see(4 * 3600 + 10, 4);
  expect(samples.recent('a').map((p) => p.price)).toEqual([3, 4]);
});
