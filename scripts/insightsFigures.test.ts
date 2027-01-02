import { expect, it } from 'vitest';
import { openInsightsRow, toInsightsRow } from '../src/domain/insights';
import { insightsTask } from '../src/features/insights/insightsPrompt';
import { expectedSession, followedFrom, inWords, isQuietDay, joinWords, percentInWords, readFollowed, recentHeadlines, workOut, type Figures, type Price } from './insightsFigures';

const prices = new Map<string, Price>([
  ['DEMO1', { currency: 'USD', now: 9, before: 10 }],
  ['DEMO2', { currency: 'AUD', now: 21, before: 20 }],
  ['DEMO3', { currency: 'USD', now: 0.5, before: 0.4 }],
]);
const figures: Figures = {
  market: 'closed', holdingsAsOf: '2026-01-31T09:05:00Z', markets: [{ name: 'S&P 500', text: '−0.3%' }],
  ...workOut(readFollowed(['DEMO2:10:0', 'DEMO1:100:1000', 'DEMO3']), prices, new Map([['USD', 1.5]])),
};
const words = {
  summary: 'A quiet night.', news: [], comingUp: [],
  movers: [{ symbol: 'DEMO3', reason: 'A new product', more: 'It sold well.' }, { symbol: 'DEMO1', reason: 'No clear reason found', more: 'Nothing explains it.', link: null }],
};

it('works out changes and profit in Australian dollars', () => {
  // DEMO1 lost 100 × US$1 = $150 and DEMO2 gained $10, against $1,500 + $200 before.
  expect(figures.shares).toEqual({ change: -140, percent: -8.2 });
  expect(figures.held).toEqual([
    { symbol: 'DEMO1', percent: -10, change: -150, profit: { amount: 350, percent: 35 } },
    { symbol: 'DEMO2', percent: 5, change: 10, profit: null },
  ]);
  expect(figures.watching).toEqual([{ symbol: 'DEMO3', percent: 25, price: 'US$0.5000' }]);
});

it('puts the figures beside the words, in the layout the app reads', () => {
  const page = openInsightsRow(toInsightsRow(joinWords(words, figures, new Date('2026-01-31T21:20:05.123Z'))));
  expect(page.movers.map(({ symbol, change }) => [symbol, change])).toEqual([['DEMO3', null], ['DEMO1', -150]]);
  expect(page.others.map(({ symbol }) => symbol)).toEqual(['DEMO2']);
  expect(page.writtenAt).toBe(Date.parse('2026-01-31T21:20:05Z'));
});

const section = (url: string) => [{ title: 'Demo Letter', stories: [{ title: 'A point', more: 'More.', link: { title: 'Demo Letter', url } }] }];

it('keeps codes in email links out of the sheet', () => {
  const { sections } = openInsightsRow(toInsightsRow(joinWords({ ...words, sections: section('https://www.example.com/post-1?token=secret&a=1#top') }, figures, new Date())));
  expect(sections).toMatchObject(section('https://www.example.com/post-1'));
  expect(joinWords(words, figures, new Date())).not.toHaveProperty('sections');
});

it('takes only new posts from X, by the time in their number', () => {
  const now = new Date('2026-01-31T21:00:00Z');
  const post = (hoursAgo: number) => `https://x.com/demo/status/${BigInt(now.getTime() - hoursAgo * 3_600_000 - 1_288_834_974_657) << 22n}`;
  const join = (url: string) => () => joinWords({ ...words, sections: section(url) }, figures, now);
  expect(join(post(30))()['sections']).toEqual(section(post(30)));
  expect(join(post(40))).toThrow('posted 40 hours ago');
  expect(join('https://twitter.com/demo')).toThrow('one post');
  // A known post: its number says 21 March 2006, before X counted this way, so it is far too old.
  expect(join('https://x.com/jack/status/20')).toThrow('too old');
});

it('accepts the layout in the words for Claude', () => {
  const task = insightsTask('Australia/Brisbane');
  const example = task.slice(task.indexOf('\n{\n'), task.indexOf('\n}\n') + 2).replaceAll('https://…', 'https://www.example.com/story');
  const page = openInsightsRow(toInsightsRow(joinWords(JSON.parse(example), figures, new Date())));
  expect([page.movers.length, page.news.length, page.comingUp.length]).toEqual([1, 1, 1]);
});

it('looks up each thing once, and never mixes a coin with a stock', () => {
  expect(followedFrom(['DEMO1:1:1'], ['DEMO1', 'coin:BTC', 'coin:BTC'])).toHaveLength(3);
  expect(() => followedFrom(['DEMO1:1:1'], ['coin:DEMO1'])).toThrow('both a stock and a coin');
});

it('knows which session should be the newest, so a holiday shows', () => {
  // In New York: Friday 10 am, Monday 9 am, and Monday 10 am.
  expect(['2026-01-16T15:00Z', '2026-01-19T14:00Z', '2026-01-19T15:00Z'].map((time) => expectedSession(new Date(time)))).toEqual(['2026-01-16', '2026-01-16', '2026-01-19']);
});

it('knows a day when the last session was already reported', () => {
  const isQuiet = (closed: string, now: string) => isQuietDay(Date.parse(closed) / 1000, Date.parse(now) / 1000);
  const friday = '2026-01-16T21:00Z';
  // In Brisbane: 7:15 am Saturday, then 4:15 and 7:15 am Sunday, 7:15 am Monday, and Tuesday after a US holiday.
  expect(['2026-01-16T21:15Z', '2026-01-17T18:15Z', '2026-01-17T21:15Z', '2026-01-18T21:15Z', '2026-01-19T21:15Z'].map((now) => isQuiet(friday, now))).toEqual([false, true, true, true, true]);
  // Just before the next opening, the day before is still the newest to tell of.
  expect(isQuiet('2026-01-14T21:00Z', '2026-01-15T14:00Z')).toBe(false);
});

it('accepts a quiet day with no movers', () => {
  expect(openInsightsRow(toInsightsRow(joinWords({ ...words, movers: [] }, figures, new Date()))).movers).toEqual([]);
});

it('refuses a stock that has no figures', () => {
  expect(() => joinWords({ ...words, movers: [{ symbol: 'DEMO9' }] }, figures, new Date())).toThrow('DEMO9');
  expect(() => workOut(readFollowed(['DEMO9:1:1']), prices, new Map())).toThrow('DEMO9 has no price');
  expect(() => workOut(readFollowed(['DEMO1:1:1']), prices, new Map())).toThrow('No exchange rate for USD');
});

it('keeps only new headlines with a safe link, on one line each', () => {
  const now = Date.parse('2026-01-31T21:00:00Z') / 1000;
  const story = { title: 'DEMO1\nfalls', publisher: 'Example', link: 'https://www.example.com/a', providerPublishTime: now - 3_600 };
  expect(recentHeadlines([story, { ...story, providerPublishTime: now - 40 * 3_600 }, { ...story, link: 'http://www.example.com' }], now, 5))
    .toEqual(['  01-31 20:00 Example: DEMO1 falls https://www.example.com/a']);
});

it('reads what is held and watched, and refuses anything unclear', () => {
  expect(readFollowed(['coin:BTC:0.5:9000', 'DEM.A'])).toEqual([
    { symbol: 'BTC', isCoin: true, held: { units: 0.5, cost: 9000 } }, { symbol: 'DEM.A', isCoin: false, held: null },
  ]);
  for (const word of ['DEMO1:1,000:5', 'DEMO1:100', 'DEMO1:1:2:3', '', 'DE MO']) expect(() => readFollowed([word])).toThrow();
});

it('writes percentages and prices the way the app does', () => {
  expect([percentInWords(-0.34), percentInWords(1.25), percentInWords(0)]).toEqual(['−0.3%', '+1.3%', '0.0%']);
  expect([inWords(1234.5, 'AUD'), inWords(50, 'USD'), inWords(2, 'NZD')]).toEqual(['$1,234.50', 'US$50.00', 'NZD 2.00']);
});
