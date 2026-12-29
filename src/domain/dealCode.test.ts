import { expect, it } from 'vitest';
import { isDealCode, isDealCodeOf, isSameDeal } from './dealCode';

it('matches a statement’s code to the end of the full reference, however long its last number is', () => {
  expect(isDealCodeOf('1001~1001', 'DEMO1:2221001~1001')).toBe(true);
  expect(isDealCodeOf('001~10001', 'DEMO1:2220001~10001')).toBe(true);
  expect(isDealCodeOf('002~10001', 'DEMO1:2220001~10001')).toBe(false);
  expect(isDealCodeOf('DEMO1:2220001~10001', 'DEMO1:2220001~10001')).toBe(false);
});

it('knows a short code from a full reference', () => {
  expect(['1001~1001', ' 001~10001 ', 'DEMO1:2221001~1001', '2221001~1001', '1001', null].map(isDealCode)).toEqual([true, true, false, false, false, false]);
});

it('takes a statement’s trade and the full record as one, but not two full records', () => {
  const trade = { side: 'sell' as const, units: 100, date: '2026-01-05', totalHome: 1500 };
  const [short, full] = [{ ...trade, reference: '001~10001' }, { ...trade, reference: 'DEMO1:2220001~10001' }];
  expect(isSameDeal(short, full, true)).toBe(true);
  expect(isSameDeal(full, { ...short, date: '2026-01-06' }, true)).toBe(true);
  expect(isSameDeal(full, { ...full, reference: 'DEMO2:2220001~10001' }, true)).toBe(false);
  expect(isSameDeal(short, { ...full, units: 5, date: '2026-03-05' }, true)).toBe(false);
});
