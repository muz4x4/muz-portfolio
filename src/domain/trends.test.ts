import { expect, it } from 'vitest';
import { newestInsights } from './insights';
import { MOST_TRENDS, openTrendsRow, toTrendsRow, trendsRows, trendsView } from './trends';

const NOW = Date.parse('2026-03-01T00:00:00Z');
const changes = { month: 1, quarter: -2, half: 3, year: null };
const note = (reason: string) => ({ reason, more: 'More.', link: { title: 'Example', url: 'https://www.example.com/a' } });
const look = (written: string, kind: 'week' | 'month', notes: Record<string, string>, more: object = {}) => ({
  kind, written, summary: 'Made up.', markets: [{ name: 'Demo 500', changes }],
  topics: [{ title: 'Economy', direction: 'mixed', more: 'More.', wrongIf: 'Less.', link: null }],
  shares: ['DEMO1', 'DEMO2'].map((symbol) => ({ symbol, changes, note: notes[symbol] ? note(notes[symbol]) : null })), ...more,
});
const month = toTrendsRow(look('2026-02-06T21:20:00Z', 'month', { DEMO1: 'Old one', DEMO2: 'Old two' }));
const week = toTrendsRow(look('2026-02-13T21:20:00Z', 'week', { DEMO1: 'New one' }));

it('keeps the longer look, and each share’s newest reason, when a week’s look has less', () => {
  const view = trendsView(trendsRows([month, week], NOW));
  expect(view?.newest.kind).toBe('week');
  expect(view?.month?.writtenAt).toBe(Date.parse('2026-02-06T21:20:00Z'));
  expect(view?.shares.map(({ note: known }) => [known?.reason, known?.writtenAt])).toEqual([
    ['New one', Date.parse('2026-02-13T21:20:00Z')], ['Old two', Date.parse('2026-02-06T21:20:00Z')],
  ]);
  expect(trendsView([])).toBeNull();
});

it('keeps the newest list of dates when a later look has none, and reads looks from before there were any', () => {
  const dates = [{ date: '2026-03-18', time: '14:00', kind: 'economy', title: 'Made-up decision', more: 'More.', link: null }];
  const dated = toTrendsRow(look('2026-02-06T21:20:00Z', 'month', {}, { dates, calendarChecked: true }));
  const view = trendsView(trendsRows([dated, week], NOW));
  expect([view?.ahead?.dates, view?.ahead?.writtenAt, view?.calendarCheckedAt]).toEqual([dates, Date.parse('2026-02-06T21:20:00Z'), Date.parse('2026-02-06T21:20:00Z')]);
  expect(trendsView([week])).toMatchObject({ ahead: null, calendarCheckedAt: null });
});

it('passes over rows that are half written, from the future or not trends, and keeps only the last few', () => {
  const later = toTrendsRow(look('2026-04-03T21:20:00Z', 'month', {}));
  expect(trendsRows([{ ...week, contents: week.contents.slice(0, 50) }, later, { key: 'insights:2026-02-13T21:20:00.000Z' }, {}, month, month], NOW)).toEqual([month]);
  const many = Array.from({ length: 9 }, (_, day) => toTrendsRow(look(`2026-01-0${day + 1}T21:20:00Z`, 'week', {})));
  expect(trendsRows(many, NOW)).toHaveLength(MOST_TRENDS);
});

it('is never taken for a daily summary, by this version or an earlier one', () => {
  expect(newestInsights([month, week], NOW)).toBeNull();
});

it('refuses a row with any fault whole', () => {
  const good = look('2026-02-06T21:20:00Z', 'month', {});
  for (const [fault, says] of [
    [{ kind: 'year' }, 'kind must be week or month'],
    [{ dates: [{ date: '2026-03-01', time: '2 pm', kind: 'economy', title: 'x', more: 'x', link: null }] }, 'dates[0].time'],
    [{ dates: [{ date: '2026-03-01', time: null, kind: 'rumour', title: 'x', more: 'x', link: null }] }, 'dates[0].kind'],
    [{ topics: [{ ...good.topics[0], direction: 'sideways' }] }, 'topics[0].direction'],
    [{ topics: [{ ...good.topics[0], link: { title: 'x', url: 'http://www.example.com' } }] }, 'https'],
    [{ shares: [good.shares[0], good.shares[0]] }, 'listed twice'],
    [{ checks: [{ title: 'x', since: 'last month', yardstick: null, result: 'right', more: 'x' }] }, 'checks[0].since'],
    [{ ideas: [{ title: 'x', evidence: 'x', against: '', priced: 'x', watchFor: 'x', yardstick: 'XLU', link: null }] }, 'ideas[0].against'],
  ] as const) expect(() => toTrendsRow({ ...good, ...fault })).toThrow(says);
  expect(() => openTrendsRow({ ...month, key: week.key })).toThrow('key must be');
});
