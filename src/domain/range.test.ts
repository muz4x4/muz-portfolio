import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { pricePeriod, rangeDay, rangeStart } from './range';

describe('rangeStart', () => {
  it.each([
    ['5D', '2026-03-24'], ['1M', '2026-02-28'], ['6M', '2025-09-30'],
    ['YTD', '2025-12-31'], ['1Y', '2025-03-31'], ['5Y', '2021-03-31'], ['1D', null], ['ALL', null],
  ] as const)('%s', (range, start) => {
    expect(rangeStart(range, '2026-03-31')).toBe(start);
  });
});

describe('5D', () => {
  const startAt = (iso: string) => rangeStart('5D', rangeDay('5D', Date.parse(iso)));

  it('covers the last five US sessions on every morning of an Australian week', () => {
    // 9 am in Brisbane is 11 pm the day before in UTC. The Monday there still has Friday's session as its newest.
    const starts = ['22', '23', '24', '25', '26', '27', '28'].map((day) => startAt(`2026-03-${day}T23:00:00Z`));
    expect(starts).toEqual(['2026-03-13', '2026-03-16', '2026-03-17', '2026-03-18', '2026-03-19', '2026-03-20', '2026-03-20']);
  });
  it('moves on when a session begins, not at midnight', () => {
    expect(startAt('2026-03-24T13:29:00Z')).toBe('2026-03-16');
    expect(startAt('2026-03-24T13:30:00Z')).toBe('2026-03-17');
  });
  it('steps over a holiday', () => {
    // Good Friday 2026 is 3 April.
    expect(startAt('2026-04-06T20:00:00Z')).toBe('2026-03-27');
  });
  it('counts back from the last trading day when given a day without trading', () => {
    expect(rangeStart('5D', '2026-03-28')).toBe(rangeStart('5D', addDays('2026-03-28', -1)));
  });
});

describe('pricePeriod', () => {
  const today = '2026-03-31';
  it('is every price for ALL, and names its first day', () => {
    expect(pricePeriod('ALL', today, '2007-05-01')).toEqual({ from: '2007-05-01', since: '2007-05-01' });
  });
  it('is the range itself when the prices go back far enough', () => {
    expect(pricePeriod('5Y', today, '2007-05-01')).toEqual({ from: '2021-03-31', since: null });
  });
  it('says so when the prices begin after the range does', () => {
    expect(pricePeriod('5Y', today, '2024-08-01')).toEqual({ from: '2024-08-01', since: '2024-08-01' });
    expect(pricePeriod('1Y', today, '2024-08-01')).toEqual({ from: '2025-03-31', since: null });
  });
  it('doesn’t mind a few days without trading at the start', () => {
    expect(pricePeriod('5Y', today, '2021-04-05')).toEqual({ from: '2021-04-05', since: null });
  });
  it('is nothing without prices', () => {
    expect(pricePeriod('ALL', today, null)).toBeNull();
  });
});
