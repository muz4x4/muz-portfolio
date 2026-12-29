import { describe, expect, it } from 'vitest';
import { closeOn, convertSeries, crossRate, mergeSeries, seriesDisagree } from './dailySeries';
import type { DailySeries } from './types';

const series: DailySeries = {
  currency: 'USD',
  closes: [{ date: '2026-01-02', close: 10 }, { date: '2026-01-05', close: 11 }, { date: '2026-01-06', close: 12 }],
};

describe('closeOn', () => {
  it('gives the close on a trading day', () => expect(closeOn(series, '2026-01-05')).toBe(11));
  it('uses the last close before a weekend day', () => expect(closeOn(series, '2026-01-04')).toBe(10));
  it('uses the latest close after the end', () => expect(closeOn(series, '2026-02-01')).toBe(12));
  it('never guesses a price from before the series starts', () => expect(closeOn(series, '2026-01-01')).toBeNull());
});

describe('mergeSeries', () => {
  it('replaces overlapping days and adds new ones in order', () => {
    const merged = mergeSeries(series, { currency: 'USD', closes: [{ date: '2026-01-06', close: 12.5 }, { date: '2026-01-07', close: 13 }] });
    expect(merged.closes.map((c) => c.close)).toEqual([10, 11, 12.5, 13]);
  });
});

describe('seriesDisagree', () => {
  it('notices a share split, where every old close is restated', () => {
    expect(seriesDisagree(series, { currency: 'USD', closes: [{ date: '2026-01-05', close: 5.5 }] })).toBe(true);
  });
  it('allows a small correction', () => {
    expect(seriesDisagree(series, { currency: 'USD', closes: [{ date: '2026-01-05', close: 11.01 }] })).toBe(false);
  });
});

describe('convertSeries', () => {
  it('uses each day’s own rate and drops days with none', () => {
    const rateOn = (date: string) => (date === '2026-01-02' ? null : date === '2026-01-05' ? 1.5 : 2);
    expect(convertSeries(series, 'AUD', rateOn)).toEqual({ currency: 'AUD', closes: [{ date: '2026-01-05', close: 16.5 }, { date: '2026-01-06', close: 24 }] });
  });
  it('converts every price of a day, but never its volume', () => {
    const day = { date: '2026-01-05', close: 11, open: 10, high: 12, low: 9, volume: 500 };
    expect(convertSeries({ currency: 'USD', closes: [day] }, 'AUD', () => 2).closes).toEqual([{ date: '2026-01-05', close: 22, open: 20, high: 24, low: 18, volume: 500 }]);
  });
  it('leaves a series already in that currency untouched', () => {
    expect(convertSeries(series, 'USD', () => null)).toBe(series);
  });
});

describe('crossRate', () => {
  const toHome = (currency: string) => (currency === 'AUD' ? 1 : currency === 'USD' ? 1.5 : null);
  it('turns one currency into another by way of the home one', () => expect(crossRate('AUD', 'USD', toHome)).toBeCloseTo(1 / 1.5));
  it('needs no exchange rate for a currency into itself', () => expect(crossRate('CAD', 'CAD', toHome)).toBe(1));
  it('is unknown while a rate is missing', () => expect(crossRate('CAD', 'USD', toHome)).toBeNull());
});
