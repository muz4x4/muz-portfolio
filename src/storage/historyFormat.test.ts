import { expect, it } from 'vitest';
import { readHistory } from './historyFormat';

const good = { series: { currency: 'USD', closes: [{ date: '2026-01-02', close: 1, open: 1, high: 2, low: 0.5, volume: null }, { date: '2026-01-05', close: 2, volume: 9 }] }, checkedOn: '2026-01-06' };

it('reads what was written', () => {
  expect(readHistory({ a: good })).toEqual({ a: good });
});

it('leaves out a damaged series and keeps the others', () => {
  const backwards = { ...good, series: { ...good.series, closes: [...good.series.closes].reverse() } };
  expect(readHistory({ a: good, b: { ...good, checkedOn: 'soon' }, c: backwards, d: { series: { currency: 'XYZ', closes: [] }, checkedOn: '2026-01-06' }, e: null })).toEqual({ a: good });
});
