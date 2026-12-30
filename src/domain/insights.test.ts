import { expect, it } from 'vitest';
import { claudeAddress, newestInsights, openInsightsRow, toInsightsRow } from './insights';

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

it('ranks held and watched moves together, and never counts a watched one in the sum', () => {
  const watched = { symbol: 'DEMO3', percent: 6.2, change: null, reason: 'Made-up reason', more: 'More of it.', profit: null, link: null };
  const { movers, watching } = openInsightsRow(toInsightsRow({ ...good, movers: [mover, watched], watching: [{ symbol: 'DEMO3', percent: 6.2, price: 'US$50.00' }] }));
  expect(movers.map(({ symbol, change }) => [symbol, change])).toEqual([['DEMO3', null], ['DEMO1', -90]]);
  expect(watching).toEqual([{ symbol: 'DEMO3', percent: 6.2, price: 'US$50.00' }]);
  // One written before the watchlist was included.
  expect(openInsightsRow(toInsightsRow(good)).watching).toEqual([]);
});

it('reads extra parts, and does without them', () => {
  expect(openInsightsRow(toInsightsRow(good)).sections).toEqual([]);
  const sections = [{ title: 'Demo Letter', stories: [{ title: 'Made-up point', more: 'More of it.', link }] }];
  expect(openInsightsRow(toInsightsRow({ ...good, sections })).sections).toEqual([{ title: 'Demo Letter', stories: [{ title: 'Made-up point', when: null, more: 'More of it.', link }] }]);
});

it('opens only a page of Claude’s as the user’s task', () => {
  expect(claudeAddress(' https://claude.ai/code/routines/demo?from=app#top ')).toBe('https://claude.ai/code/routines/demo');
  for (const bad of ['', 'demo', 'https://claude.ai', 'http://claude.ai/code', 'https://claude.ai.example.com/code', 'https://example.com/claude.ai', `https://claude.ai${'@'}example.com/code`, 'https://claude.ai:8080/code', 'javascript:alert(1)']) {
    expect(claudeAddress(bad)).toBeNull();
  }
});

it.each([
  ['a script address', { news: [{ ...good.news[0], link: { ...link, url: 'javascript:alert(1)' } }] }, /https/],
  ['an address that isn’t secure', { news: [{ ...good.news[0], link: { ...link, url: 'http://news.example.com' } }] }, /https/],
  ['an address that hides where it goes', { news: [{ ...good.news[0], link: { ...link, url: `https://bank.example${'@'}evil.example` } }] }, /https/],
  ['an unsafe link in an extra part', { sections: [{ title: 'Demo Letter', stories: [{ ...good.news[0], link: { ...link, url: 'javascript:alert(1)' } }] }] }, /https/],
  ['an extra part with no heading', { sections: [{ stories: [] }] }, /sections\[0\].title/],
  ['sums that don’t add up', { shares: { change: 120, percent: 0.8 } }, /add up/],
  ['a fall shown as a gain', { movers: [{ ...mover, percent: 4.5 }] }, /different directions/],
  ['a stock counted twice', { others: [{ symbol: 'DEMO1', percent: -0.4, change: -30 }] }, /twice/],
  ['a watched one twice', { watching: [1, 2].map(() => ({ symbol: 'DEMO3', percent: 1, price: 'US$50.00' })) }, /twice/],
  ['a change left out', { movers: [{ ...mover, change: undefined }] }, /change/],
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
