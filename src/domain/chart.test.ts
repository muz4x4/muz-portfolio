import { describe, expect, it } from 'vitest';
import { buildChart, type ChartInputs } from './chart';
import { createIndicator, createInstrument } from './instrument';
import { extendedDay } from './marketHours';
import type { PricePoint, Quote } from './types';

const at = (iso: string) => Date.parse(iso);
const stock = createInstrument('stock', 'DEMO1', 'Demo Company 1', 'USD');
const coin = createInstrument('crypto', 'DEMO', 'Demo Coin', 'AUD');
const quote: Quote = { price: 110, time: at('2026-01-05T18:00:00Z'), previousClose: 100, delivery: 'live', extended: null };

const inputs: ChartInputs = {
  instrument: stock,
  quote,
  daily: { currency: 'USD', closes: [{ date: '2025-12-05', close: 80 }, { date: '2025-12-31', close: 90 }, { date: '2026-01-02', close: 100 }] },
  intraday: [
    { time: at('2026-01-02T20:55:00Z'), price: 99 },
    { time: at('2026-01-05T14:30:00Z'), price: 101 },
    { time: at('2026-01-05T17:55:00Z'), price: 109 },
  ],
  samples: [],
  recent: [],
  averageCost: 75,
  now: at('2026-01-05T18:00:01Z'),
  today: '2026-01-06',
};
const prices = (points: PricePoint[]) => points.map((p) => p.price);

describe('an indicator, which has only daily levels', () => {
  const indicator = { ...inputs, instrument: createIndicator('DEMO500'), intraday: [], averageCost: null };
  it('gives the change today without drawing a line', () => {
    expect(buildChart({ ...indicator, samples: [{ time: at('2026-01-05T15:00:00Z'), price: 104 }] }, '1D')).toMatchObject({ points: [], extendedPoints: [], day: null, change: 10, changeBase: 100 });
  });
  it('draws the past week from closes, ending at the level now', () => {
    const chart = buildChart(indicator, '5D');
    expect(prices(chart.points)).toEqual([80, 90, 100, 110]);
  });
});

describe('one-day stock chart', () => {
  it('shows today only, in the stock’s own currency, ending at the live price', () => {
    const chart = buildChart(inputs, '1D');
    expect(prices(chart.points)).toEqual([101, 109, 110]);
    expect(chart.reference).toEqual({ kind: 'previous-close', value: 100 });
    expect(chart.change).toBe(10);
  });

  it('spans pre-market to after hours, whatever has traded', () => {
    const chart = buildChart(inputs, '1D');
    const day = extendedDay('2026-01-05');
    expect(chart.day).toEqual(day);
  });

  it('draws trades outside the main session as a separate line', () => {
    const late = { ...quote, price: 112, time: at('2026-01-05T21:00:00Z'), extended: { price: 115, time: at('2026-01-05T22:30:00Z'), session: 'after-hours' as const } };
    const chart = buildChart({ ...inputs, quote: late, samples: [{ time: at('2026-01-05T22:00:00Z'), price: 114 }], now: at('2026-01-05T22:30:01Z') }, '1D');
    expect(prices(chart.extendedPoints)).toEqual([112, 114, 115]);
    expect(chart.points.at(-1)?.price).toBe(112);
  });

  it('moves to the new day in pre-market, measured from the last close', () => {
    const preMarket = { ...quote, price: 112, time: at('2026-01-05T21:00:00Z'), extended: { price: 115, time: at('2026-01-06T12:00:00Z'), session: 'pre-market' as const } };
    const chart = buildChart({ ...inputs, quote: preMarket, now: at('2026-01-06T12:00:01Z') }, '1D');
    expect(chart.points).toEqual([]);
    expect(prices(chart.extendedPoints)).toEqual([115]);
    expect(chart.reference?.value).toBe(112);
  });
});

describe('a day with its start missing', () => {
  const late: Quote = { ...quote, time: at('2026-01-05T21:00:00Z'), extended: { price: 115, time: at('2026-01-05T22:30:00Z'), session: 'after-hours' } };
  const seenLate = { ...inputs, quote: late, samples: [{ time: at('2026-01-05T22:00:00Z'), price: 114 }], now: at('2026-01-05T22:30:01Z') };

  it('is noticed while the main session hasn’t been downloaded', () => {
    expect(buildChart({ ...seenLate, intraday: [] }, '1D').isPatchy).toBe(true);
    const yesterday = inputs.intraday.slice(0, 1);
    expect(buildChart({ ...seenLate, intraday: yesterday }, '1D').isPatchy).toBe(true);
    expect(buildChart(seenLate, '1D').isPatchy).toBe(false);
  });

  it('isn’t one the app saw from the start, or one before the market opens', () => {
    const samples = [{ time: at('2026-01-05T14:35:00Z'), price: 101 }];
    expect(buildChart({ ...inputs, intraday: [], samples }, '1D').isPatchy).toBe(false);
    const early: Quote = { ...late, extended: { price: 115, time: at('2026-01-06T12:00:00Z'), session: 'pre-market' } };
    expect(buildChart({ ...inputs, quote: early, now: at('2026-01-06T12:00:01Z') }, '1D').isPatchy).toBe(false);
  });
});

describe('five-day chart', () => {
  // Five sessions to Monday 5 January, over New Year's Day, go back to the close on Friday 26 December.
  const daily = { currency: 'USD' as const, closes: [{ date: '2025-12-24', close: 70 }, { date: '2025-12-26', close: 80 }, { date: '2025-12-29', close: 85 }] };
  const before = { time: at('2025-12-26T20:55:00Z'), price: 79 };
  const first = { time: at('2025-12-29T14:30:00Z'), price: 83 };

  it('measures the change from the close before the first session, as Home does', () => {
    const chart = buildChart({ ...inputs, daily, averageCost: null, intraday: [before, first, ...inputs.intraday] }, '5D');
    expect(prices(chart.points)).toEqual([83, 99, 101, 109, 110]);
    expect(chart).toMatchObject({ change: 30, changeBase: 80, reference: { kind: 'range-start', value: 80 } });
  });
  it('measures it from the first price when that close isn’t known', () => {
    expect(buildChart({ ...inputs, daily: null, intraday: [before, first] }, '5D')).toMatchObject({ change: 27, changeBase: 83 });
  });
});

describe('volumes', () => {
  it('adds up each quarter of an hour on the 5D chart', () => {
    const minutes = (past: number, volume: number) => ({ time: at('2026-01-05T15:00:00Z') + past * 60_000, price: 100, volume });
    const { volumes } = buildChart({ ...inputs, intraday: [minutes(0, 1), minutes(5, 2), minutes(10, 4), minutes(15, 8)] }, '5D');
    expect(volumes).toEqual([{ time: at('2026-01-05T15:00:00Z'), volume: 7 }, { time: at('2026-01-05T15:15:00Z'), volume: 8 }]);
  });

  it('come with the prices of the day shown, and are never converted', () => {
    const intraday = inputs.intraday.map((point, index) => ({ ...point, volume: 100 + index }));
    expect(buildChart({ ...inputs, intraday }, '1D').volumes.map(({ volume }) => volume)).toEqual([101, 102]);
  });
  it('come from the daily closes for a long range, leaving out days with none', () => {
    const daily = { currency: 'USD' as const, closes: [{ date: '2025-11-01', close: 1, volume: 5 }, { date: '2025-12-31', close: 90, volume: 6 }, { date: '2026-01-02', close: 100, volume: null }] };
    expect(buildChart({ ...inputs, daily }, '1M').volumes).toEqual([{ time: at('2025-12-31'), volume: 6 }]);
  });
});

describe('longer charts', () => {
  it('starts from the close at the start of the range and ends live', () => {
    const chart = buildChart(inputs, '1M');
    expect(prices(chart.points)).toEqual([80, 90, 100, 110]);
    expect(chart.reference).toEqual({ kind: 'average-cost', value: 75 });
    expect(chart.change).toBe(30);
  });
  it('measures one that isn’t held against where the range began', () => {
    expect(buildChart({ ...inputs, averageCost: null }, '1M').reference).toEqual({ kind: 'range-start', value: 80 });
    expect(buildChart({ ...inputs, averageCost: null, daily: null }, '1M').reference).toBeNull();
  });
  it('starts ALL at the first price, and names that day', () => {
    const all = buildChart(inputs, 'ALL');
    expect(prices(all.points)).toEqual([80, 90, 100, 110]);
    expect(all.since).toBe('2025-12-05');
  });
  it('makes ALL and 5Y the same for a share younger than five years', () => {
    expect(buildChart(inputs, '5Y')).toEqual(buildChart(inputs, 'ALL'));
  });
  it('is empty, not flat, when there is no history', () => {
    const chart = buildChart({ ...inputs, daily: null }, '1Y');
    expect(chart.points).toEqual([]);
    expect(chart.change).toBeNull();
  });
  it('keeps every day of a long range, so that zooming in shows more', () => {
    const closes = Array.from({ length: 1000 }, (_, i) => ({ date: new Date(at('2022-01-01') + i * 86_400_000).toISOString().slice(0, 10), close: i }));
    const chart = buildChart({ ...inputs, daily: { currency: 'USD', closes } }, '5Y');
    expect(chart.points).toHaveLength(1001);
    expect(chart.points.at(-1)?.price).toBe(110);
  });
});

describe('crypto', () => {
  it('shows the last 24 hours, with no sessions', () => {
    const now = at('2026-01-05T18:00:00Z');
    const chart = buildChart({ ...inputs, instrument: coin, now, intraday: [{ time: now - 25 * 3_600_000, price: 1 }, { time: now - 3_600_000, price: 105 }] }, '1D');
    expect(prices(chart.points)).toEqual([105, 110]);
    expect(chart.day).toBeNull();
  });
});

describe('the last few hours', () => {
  const now = at('2026-01-05T18:00:00Z');
  const ago = (minutes: number, price: number) => ({ time: now - minutes * 60_000, price });
  const hours = { ...inputs, now, intraday: [ago(300, 90), ago(200, 95), ago(50, 104)], recent: [ago(5, 108)] };

  it('measures from the first price in view, and ends at the live one', () => {
    const hour = buildChart(hours, '1H');
    expect(prices(hour.points)).toEqual([104, 108, 110]);
    expect(hour).toMatchObject({ change: 6, changeBase: 104, reference: { kind: 'range-start', value: 104 }, day: null });
    expect(prices(buildChart(hours, '4H').points)).toEqual([95, 104, 108, 110]);
  });

  it('has the units traded in those hours only', () => {
    const traded = [{ ...ago(200, 95), volume: 7 }, { ...ago(50, 104), volume: 9 }];
    expect(buildChart({ ...hours, intraday: traded }, '1H').volumes).toEqual([{ time: now - 50 * 60_000, volume: 9 }]);
  });

  it('counts trades outside the main session', () => {
    const late = { ...hours, now: at('2026-01-05T22:00:00Z'), quote: { ...quote, extended: { price: 112, time: at('2026-01-05T21:59:00Z'), session: 'after-hours' as const } }, recent: [{ time: at('2026-01-05T21:30:00Z'), price: 111 }] };
    expect(prices(buildChart(late, '1H').points)).toEqual([111, 112]);
  });

  it('claims no change when nothing traded', () => {
    expect(buildChart({ ...hours, now: at('2026-01-06T06:00:00Z') }, '1H')).toMatchObject({ points: [], change: null });
  });
});
