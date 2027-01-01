import { expect, it } from 'vitest';
import { openTrendsRow, toTrendsRow } from '../src/domain/trends';
import { changesOf, changeSince, fromAverage, joinTrends, markIdea, markSigns, sharesToLookUp, trendsDue, type TrendFigures } from './trendFigures';
import { trendSteps } from './trendSteps';

const BRISBANE = 'Australia/Brisbane';
const at = (time: string) => Date.parse(time);

it('is due once a weekend, with the longer look first in each month', () => {
  // In Brisbane, 7:15 am on Saturday 3 January 2026, 15 minutes after the close in New York.
  const saturday = at('2026-01-02T21:15:00Z');
  expect(trendsDue([], BRISBANE, saturday)).toBe('month');
  expect(trendsDue(['trends-month:2025-12-05T21:20:00.000Z'], BRISBANE, saturday)).toBe('month');
  const month = 'trends-month:2026-01-02T21:20:00.000Z';
  expect(trendsDue([month], BRISBANE, at('2026-01-03T05:00:00Z'))).toBeNull();
  expect(trendsDue([month], BRISBANE, at('2026-01-09T21:15:00Z'))).toBe('week');
  expect(trendsDue([month, 'trends-week:2026-01-09T21:20:00.000Z'], BRISBANE, at('2026-01-11T12:00:00Z'))).toBeNull();
});

it('counts a longer look from the last week of a month for the next month too', () => {
  const [key, first, last] = ['trends-month:2025-12-30T23:20:00.000Z', at('2026-01-02T21:15:00Z'), at('2026-01-30T21:15:00Z')];
  expect([trendsDue([key], BRISBANE, first), trendsDue([key], BRISBANE, last)]).toEqual(['week', 'week']);
  expect(trendsDue([key], BRISBANE, at('2026-02-06T21:15:00Z'))).toBe('month');
  // In Brisbane, 24 December is too early, and 25 December is in the last week.
  expect(trendsDue(['trends-month:2025-12-24T13:59:00.000Z'], BRISBANE, first)).toBe('month');
  expect(trendsDue(['trends-month:2025-12-24T14:01:00.000Z'], BRISBANE, first)).toBe('week');
});

it('is not due while the week’s trading is still going, whatever the clocks do', () => {
  // Tuesday, Friday before the close, and Monday once trading is near. Then Friday's close in summer time.
  for (const time of ['2026-01-06T21:15:00Z', '2026-01-09T20:59:00Z', '2026-01-12T14:30:00Z', '2026-07-10T19:59:00Z']) expect(trendsDue([], BRISBANE, at(time)), time).toBeNull();
  expect(trendsDue([], BRISBANE, at('2026-07-10T20:01:00Z'))).toBe('month');
});

it('goes by the month where the user lives', () => {
  // Already February in Brisbane, and still January in New York.
  const [key, now] = ['trends-month:2026-01-02T21:20:00.000Z', at('2026-01-31T21:15:00Z')];
  expect([trendsDue([key], BRISBANE, now), trendsDue([key], 'America/New_York', now)]).toEqual(['month', 'week']);
});

const daily = (from: string, prices: number[]) => prices.map((price, day) => ({ date: new Date(at(`${from}T00:00:00Z`) + day * 86_400_000).toISOString().slice(0, 10), price }));

it('measures each period from the last close on or before that day', () => {
  const closes = [{ date: '2025-03-28', price: 50 }, { date: '2025-09-30', price: 80 }, { date: '2025-12-31', price: 125 }, { date: '2026-02-27', price: 200 }, { date: '2026-03-31', price: 100 }];
  expect(changesOf(closes)).toEqual({ month: -50, quarter: -20, half: 25, year: 100 });
  expect(changesOf(closes.slice(3))).toEqual({ month: -50, quarter: null, half: null, year: null });
  expect(changeSince(closes, '2025-01-01')).toBeNull();
  expect(fromAverage(daily('2025-01-01', [...Array<number>(199).fill(100), 300]))).toBe(197);
  expect(fromAverage(daily('2025-01-01', Array<number>(199).fill(100)))).toBeNull();
});

it('looks up few shares in a week, and all of them for the longer look', () => {
  const shares = [1, -9, 8, 7.9, 30, -12, 10, 11].map((week, index) => ({ symbol: `DEMO${index}`, week }));
  expect(sharesToLookUp('week', shares)).toEqual(['DEMO4', 'DEMO5', 'DEMO7', 'DEMO6', 'DEMO1']);
  expect(sharesToLookUp('month', shares)).toHaveLength(8);
});

it('marks by price, so nobody marks their own ideas', () => {
  expect([markIdea(12, 5), markIdea(-9, 0), markIdea(20, 18)]).toEqual(['right', 'wrong', 'unclear']);
  expect([markSigns('helping', 4), markSigns('hurting', 4), markSigns('hurting', -3), markSigns('helping', 1), markSigns('neutral', 9)]).toEqual(['right', 'wrong', 'right', 'unclear', 'unclear']);
});

const changes = { month: 1, quarter: 2, half: 3, year: 4 };
const figures = (kind: 'week' | 'month', checks: TrendFigures['checks'] = []): TrendFigures => ({
  kind, markets: [{ name: 'Demo 500', changes }], shares: ['DEMO1', 'DEMO2'].map((symbol) => ({ symbol, changes })), lookUp: ['DEMO1'], checks,
});
const layoutIn = (steps: string) => JSON.parse(steps.slice(steps.indexOf('\n{\n'), steps.indexOf('\n}\n') + 2).replaceAll('https://…', 'https://www.example.com/story')) as Record<string, unknown>;

it('gives a layout in the steps that the app can read', () => {
  const week = openTrendsRow(toTrendsRow(joinTrends(layoutIn(trendSteps('week', null)), figures('week'), new Date())));
  expect(week.shares.map(({ note }) => note !== null)).toEqual([true, false]);
  const marked = [{ yardstick: 'XLU', since: '2027-01-02', result: 'wrong' as const }];
  const month = openTrendsRow(toTrendsRow(joinTrends(layoutIn(trendSteps('month', null)), figures('month', marked), new Date())));
  expect([month.signs.length, month.ideas.length, month.checks[0]?.result]).toEqual([1, 1, 'wrong']);
});

it('tells it which closures the app expects, and takes an unexpected one only with a link', () => {
  const steps = trendSteps('week', null, at('2027-01-02T12:00:00Z'));
  expect(steps).toContain('in the next month: 2027-01-18 closed (Martin Luther King Jr. Day). Add');
  const words = layoutIn(steps);
  const closure = { date: '2099-01-09', time: null, kind: 'hours', title: 'Closed', more: 'More.', link: null };
  expect(() => joinTrends({ ...words, dates: [closure] }, figures('week'), new Date())).toThrow('needs a link');
  expect(() => joinTrends({ ...words, dates: [{ ...closure, date: '2026-01-09' }] }, figures('week'), at2027)).toThrow('in the past');
  const read = openTrendsRow(toTrendsRow(joinTrends(words, figures('week'), new Date())));
  expect([read.dates[0]?.time, read.isCalendarChecked]).toEqual(['14:00', true]);
});
const at2027 = new Date('2027-01-02T00:00:00Z');

it('refuses words that leave out a share or an earlier call', () => {
  const words = layoutIn(trendSteps('month', null));
  expect(() => joinTrends({ ...words, notes: [] }, figures('month'), new Date())).toThrow('nothing on DEMO1');
  expect(() => joinTrends({ ...words, notes: [{ symbol: 'DEMO9' }] }, figures('month'), new Date())).toThrow('DEMO9');
  expect(() => joinTrends(words, figures('month', [{ yardstick: null, since: '2027-01-02', result: 'wrong' }]), new Date())).toThrow('the signs');
});

it('puts the day of the last longer look in the steps', () => {
  expect(trendSteps('month', 'trends-month:2026-01-02T21:20:00.000Z')).toContain('--ideas XLU:2026-01-02 --signs helping:2026-01-02');
});
