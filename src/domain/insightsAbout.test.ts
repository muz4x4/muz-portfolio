import { describe, expect, it } from 'vitest';
import type { Insights, InsightStory } from './insights';
import { insightsAbout } from './insightsAbout';
import type { InstrumentKind } from './types';

const link = { title: 'Demo News', url: 'https://www.example.com/story' };
const story = (title: string, more = 'More about it.'): InsightStory => ({ title, more, when: null, link });
const insights: Insights = {
  writtenAt: 1, market: 'closed', holdingsAt: 1, shares: { change: 0, percent: 0 }, summary: 'Words.', markets: [],
  movers: [{ symbol: 'DEMO1', percent: 4, change: 40, reason: 'A reason', more: 'More.', profit: null, link: null }],
  others: [{ symbol: 'DEMO2', percent: 1, change: 10 }], watching: [], news: [], comingUp: [], sections: [],
};
const about = (symbol: string, name = symbol, kind: InstrumentKind = 'stock') => ({ symbol, name, kind });
const names = (words: string, symbol: string, name?: string, kind?: InstrumentKind) => insightsAbout({ ...insights, news: [story(words)] }, about(symbol, name, kind)) !== null;

it('gives a stock’s move and every story that names it, from each part', () => {
  const full: Insights = {
    ...insights, news: [story('DEMO1 rose'), story('DEMO10 fell')], comingUp: [story('Profit reports', 'It affects DEMO1.')],
    sections: [{ title: 'Demo Letter', stories: [story('On DEMO1'), { ...story('Nothing much in the others', 'DEMO1 again'), link: null }] }, { title: 'Other', stories: [story('Rates')] }],
  };
  const found = insightsAbout(full, about('DEMO1'));
  expect(found?.mover?.reason).toBe('A reason');
  expect(found?.news.map(({ title }) => title)).toEqual(['DEMO1 rose']);
  expect(found?.comingUp).toHaveLength(1);
  expect(found?.sections).toEqual([{ title: 'Demo Letter', stories: [story('On DEMO1')] }]);
});

it('says nothing about a stock with only a figure, but gives the figure beside a story', () => {
  expect(insightsAbout(insights, about('DEMO2'))).toBeNull();
  expect(insightsAbout({ ...insights, news: [story('DEMO2 news')] }, about('DEMO2'))?.figures?.percent).toBe(1);
});

describe('finding a name in a story', () => {
  it.each([
    ['Demotech’s new chip', 'DMT', 'Demotech Technologies Inc - A'],
    ['DEMOTECH falls', 'DMT', 'Demotech Corp'],
    ['Shares of Demo.com', 'DMC', 'Demo.com Inc'],
    ['It lifted (NYSE: AI)', 'AI', 'Zeta Inc'],
    ['Buyers of $AI', 'AI', 'Zeta Inc'],
    ['DEM.B rose', 'DEM.B', 'Zeta Inc'],
  ])('finds it in “%s”', (words, symbol, name) => expect(names(words, symbol, name)).toBe(true));

  it.each([
    ['AI spending is up', 'AI', 'Zeta Inc'],
    ['A higher price target', 'TGX', 'Target Corp'],
    ['Demotechnic rose', 'DMT', 'Demotech Inc'],
    ['DEMXB rose', 'DEM.B', 'Zeta Inc'],
  ])('doesn’t find it in “%s”', (words, symbol, name) => expect(names(words, symbol, name)).toBe(false));

  it('knows the big coins and gold with a small letter, but not a coin named with an ordinary word', () => {
    expect(names('Why bitcoin fell', 'BTC', 'Bitcoin', 'crypto')).toBe(true);
    expect(names('A record for gold', 'XAU', 'Gold', 'crypto')).toBe(true);
    expect(names('Goldman reports', 'XAU', 'Gold', 'crypto')).toBe(false);
    expect(names('Rates are near a peak', 'NEAR', 'Near', 'crypto')).toBe(false);
    expect(names('US dollars rose', 'USD/AUD', 'US dollars', 'currency')).toBe(false);
  });
});
