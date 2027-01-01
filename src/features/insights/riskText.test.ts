import { expect, it } from 'vitest';
import type { Quote } from '../../domain';
import { lengthOf, named, pricesUsed } from './riskText';

it('says how long, never more than there is', () => {
  expect([0, 1, 23, 24, 35, 131, null].map(lengthOf)).toEqual(['0 months', '1 month', '23 months', 'About 2 years', 'About 2 years', 'About 10 years', 'Over 50 years']);
});

it('names a list', () => {
  expect([named(['DEMO1']), named(['DEMO1', 'DEMO2', 'DEMO3'])]).toEqual(['DEMO1', 'DEMO1, DEMO2 and DEMO3']);
});

it('gives the time of the newest price, and names only the prices too old to go with it', () => {
  const at = (iso: string) => Date.parse(iso);
  const priced = (symbol: string, kind: 'stock' | 'crypto', time: string, delivery: Quote['delivery'] = 'live') => ({ symbol, kind, quote: { price: 10, time: at(time), previousClose: null, delivery, extended: null } });
  const saturday = at('2026-01-10T03:00:00Z');
  const coin = priced('DEMO4', 'crypto', '2026-01-10T02:59:50Z');
  const close = priced('DEMO1', 'stock', '2026-01-09T21:00:00Z');
  expect(pricesUsed([], saturday)).toEqual({ newest: null, older: [] });
  expect(pricesUsed([close], saturday)).toEqual({ newest: close.quote.time, older: [] });
  expect(pricesUsed([close, coin], saturday)).toEqual({ newest: coin.quote.time, older: [] });
  const typed = priced('DEMO2', 'stock', '2026-01-02T03:00:00Z', 'typed');
  const missed = priced('DEMO3', 'stock', '2026-01-02T21:00:00Z');
  expect(pricesUsed([close, coin, typed, missed], saturday).older).toEqual(['DEMO2', 'DEMO3']);
});
