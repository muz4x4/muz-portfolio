import { describe, expect, it } from 'vitest';
import { compareFrom, describeRatio, holdingValues, positionsByDay, ratioOf, tradeDays, withLivePrice } from './analysis';
import type { DailyClose, Trade } from './types';

const days = (closes: [string, number][]): DailyClose[] => closes.map(([date, close]) => ({ date, close }));
const week = days([['2026-01-05', 10], ['2026-01-06', 11], ['2026-01-07', 12], ['2026-01-08', 20], ['2026-01-09', 30]]);

let entered = 0;
const trade = (side: Trade['side'], date: string, units: number, totalHome: number): Trade => ({
  id: `${side} ${date} ${units}`, instrumentId: 'stock:DEMO1', side, units, priceEach: null, totalHome, date, reference: null, source: 'typed', enteredAt: (entered += 1),
});

describe('withLivePrice', () => {
  it('adds a day when the history has not reached it', () => {
    expect(withLivePrice(week, { date: '2026-01-12', price: 31 }).at(-1)).toEqual({ date: '2026-01-12', close: 31 });
  });
  it('stretches the day it already has', () => {
    const day = { date: '2026-01-09', open: 21, high: 30, low: 20, close: 29, volume: 5 };
    expect(withLivePrice([day], { date: '2026-01-09', price: 31 })).toEqual([{ ...day, close: 31, high: 31 }]);
    expect(withLivePrice([day], { date: '2026-01-09', price: 19 })).toEqual([{ ...day, close: 19, low: 19 }]);
  });
  it('ignores a price older than the history', () => expect(withLivePrice(week, { date: '2026-01-08', price: 99 })).toBe(week));
  it('leaves the history alone with no price', () => expect(withLivePrice(week, null)).toBe(week));
});

describe('positionsByDay and holdingValues', () => {
  const trades = [trade('buy', '2026-01-06', 100, 1_000), trade('buy', '2026-01-07', 100, 1_400), trade('sell', '2026-01-08', 50, 1_100)];
  it('steps at each buy and sale', () => {
    const positions = positionsByDay(week, trades);
    expect(positions.map((position) => position?.units ?? null)).toEqual([null, 100, 200, 150, 150]);
    expect(positions.map((position) => position?.averageHome ?? null)).toEqual([null, 10, 12, 12, 12]);
    expect(holdingValues(week, positions)).toEqual([
      { date: '2026-01-06', value: 1_100 }, { date: '2026-01-07', value: 2_400 }, { date: '2026-01-08', value: 3_000 }, { date: '2026-01-09', value: 4_500 },
    ]);
  });
  it('counts a weekend trade from the next day with a price', () => {
    const later = [...week, { date: '2026-01-12', close: 40 }];
    expect(positionsByDay(later, [trade('buy', '2026-01-10', 5, 100)]).map((position) => position?.units ?? null)).toEqual([null, null, null, null, null, 5]);
  });
  it('counts a trade newer than every price on the last day, so the value now is right', () => {
    expect(positionsByDay(week, [trade('buy', '2026-01-10', 5, 100)]).at(-1)?.units).toBe(5);
  });
  it('is worth nothing once sold out, and has no average', () => {
    const positions = positionsByDay(week, [trade('buy', '2026-01-05', 10, 100), trade('sell', '2026-01-07', 10, 120)]);
    expect(holdingValues(week, positions).map(({ value }) => value)).toEqual([100, 110, 0, 0, 0]);
    expect(positions[3]?.averageHome).toBeNull();
  });
});

describe('tradeDays', () => {
  const trades = [trade('buy', '2026-01-06', 100, 1_000), trade('sell', '2026-01-08', 40, 800), trade('buy', '2026-01-08', 10, 200)];
  it('groups a day’s trades, with units held after each and the profit on a sale', () => {
    const [first, second, ...others] = tradeDays(week, trades);
    expect(others).toEqual([]);
    expect(first).toMatchObject({ date: '2026-01-06', trades: [{ unitsAfter: 100, profit: null, profitPercent: null }] });
    expect(second?.trades.map(({ unitsAfter, profit }) => [unitsAfter, profit])).toEqual([[60, 400], [70, null]]);
    expect(second?.trades[0]?.profitPercent).toBeCloseTo(100);
  });
  it('leaves out trades from before the chart starts', () => {
    expect(tradeDays(week, [trade('buy', '2025-12-01', 1, 1)])).toEqual([]);
  });
});

describe('compareFrom', () => {
  it('measures each from the same day, as a percentage', () => {
    const other = days([['2026-01-05', 200], ['2026-01-06', 100], ['2026-01-09', 150]]);
    expect(compareFrom([week, other], '2026-01-06')).toEqual({
      from: '2026-01-06',
      lines: [
        [{ date: '2026-01-06', value: 0 }, { date: '2026-01-07', value: expect.closeTo(100 / 11) as number }, { date: '2026-01-08', value: expect.closeTo(900 / 11) as number }, { date: '2026-01-09', value: expect.closeTo(1900 / 11) as number }],
        [{ date: '2026-01-06', value: 0 }, { date: '2026-01-09', value: 50 }],
      ],
    });
  });
  it('starts later when one of them is newer, so all start together', () => {
    expect(compareFrom([week, week.slice(2)], '2026-01-05').from).toBe('2026-01-07');
  });
  it('starts from the last close when the first day is a weekend for one', () => {
    const coin = days([['2026-01-09', 10], ['2026-01-10', 20], ['2026-01-12', 30]]);
    const stock = days([['2026-01-09', 5], ['2026-01-12', 10]]);
    expect(compareFrom([coin, stock], '2026-01-10').lines).toEqual([
      [{ date: '2026-01-10', value: 0 }, { date: '2026-01-12', value: 50 }],
      [{ date: '2026-01-10', value: 0 }, { date: '2026-01-12', value: 100 }],
    ]);
  });
});

describe('ratioOf', () => {
  it('uses only days both have, and measures the usual range', () => {
    const other = days([['2026-01-05', 5], ['2026-01-07', 3], ['2026-01-08', 0]]);
    expect(ratioOf(week, other, '2026-01-01')).toEqual({
      values: [{ date: '2026-01-05', value: 2 }, { date: '2026-01-07', value: 4 }],
      average: 3,
      deviation: 1,
    });
  });
  it('has no average with fewer than two days', () => expect(ratioOf(week, week, '2026-01-09')).toBeNull());
});

describe('describeRatio', () => {
  const say = (now: number) => describeRatio({ now, average: 2, deviation: 0.5 });
  it('says where it is in plain words', () => {
    expect(say(2.1)).toBe('close to its average');
    expect(say(2.6)).toBe('1.2 standard deviations above its average');
    expect(say(1)).toBe('2.0 standard deviations below its average');
  });
  it('copes with a ratio that never moved', () => expect(describeRatio({ now: 2.1, average: 2, deviation: 1e-16 })).toBe('close to its average'));
});
