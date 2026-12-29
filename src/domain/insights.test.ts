import { expect, it } from 'vitest';
import { newestInsights, openInsightsRow, toInsightsRow } from './insights';

const link = { title: 'Demo News', url: 'https://news.example.com/story' };
const good = {
  written: '2026-01-06T21:20:00Z', market: 'closed', holdingsAsOf: '2026-01-06T09:00:00Z',
  shares: { change: -120, percent: -0.8 }, summary: 'You fell a little.',
  markets: [{ name: 'Demo 500', text: '−0.3%' }],
  movers: [{ symbol: 'DEMO1', percent: -4.5, change: -90, reason: 'Made-up reason', more: 'More of it.', profit: { amount: 300, percent: 18.6 }, link }],
  others: [{ symbol: 'DEMO2', percent: -0.4, change: -30 }],
  news: [{ title: 'Made-up story', more: 'More of it.', link: null }],
  comingUp: [{ when: 'Thu 5 am', title: 'Made-up date', more: 'Why it matters.', link: null }],
};
const [mover] = good.movers;
const written = (at: string) => ({ ...good, written: at });
const NOW = Date.parse('2026-01-07T00:00:00Z');

it('reads back what it wrote', () => {
  const insights = openInsightsRow(toInsightsRow(good));
  expect(insights).toMatchObject({ writtenAt: Date.parse(good.written), shares: good.shares, movers: good.movers, others: good.others });
  expect(insights.news[0]?.when).toBeNull();
});

it.each([
  ['a script address', { news: [{ ...good.news[0], link: { ...link, url: 'javascript:alert(1)' } }] }, /https/],
  ['an address that isn’t secure', { news: [{ ...good.news[0], link: { ...link, url: 'http://news.example.com' } }] }, /https/],
  ['an address that hides where it goes', { news: [{ ...good.news[0], link: { ...link, url: `https://bank.example${'@'}evil.example` } }] }, /https/],
  ['sums that don’t add up', { shares: { change: 120, percent: 0.8 } }, /add up/],
  ['a fall shown as a gain', { movers: [{ ...mover, percent: 4.5 }] }, /different directions/],
  ['a stock counted twice', { others: [{ symbol: 'DEMO1', percent: -0.4, change: -30 }] }, /twice/],
  ['a number written as words', { shares: { change: '-120', percent: -0.8 } }, /number/],
  ['text turned around', { summary: 'You \u202Efell' }, /shown/],
  ['far too much text', { summary: 'x'.repeat(2_000) }, /summary/],
  ['a missing part', { movers: undefined }, /movers/],
  ['a time with no zone', { written: '2026-01-06 21:20' }, /UTC/],
])('refuses %s', (_name, change, reason) => {
  expect(() => toInsightsRow({ ...good, ...change })).toThrow(reason);
});

it('takes the newest good row, whatever order they are in, and passes over bad ones', () => {
  const [older, newer] = [toInsightsRow(good), toInsightsRow(written('2026-01-06T22:20:00Z'))];
  const half = toInsightsRow(written('2026-01-06T23:00:00Z'));
  const rows = [
    newer, older, {}, { version: '1', key: 'x', contents: '=1+1' },
    { ...half, contents: half.contents.slice(0, 200) },
    { ...half, key: older.key },
    { ...half, version: '2' },
    // From a clock that is wrong, so it would stay on top for good.
    toInsightsRow(written('2027-01-06T22:20:00Z')),
  ];
  expect(newestInsights(rows, NOW)?.row).toEqual(newer);
  expect(newestInsights([], NOW)).toBeNull();
});
