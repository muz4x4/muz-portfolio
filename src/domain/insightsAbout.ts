import { companyName } from './companyName';
import type { InsightMove, InsightMover, Insights, InsightSection, InsightStory, InsightWatched } from './insights';
import type { Instrument } from './types';

/** What one summary says about one stock or coin. */
export interface InsightsAbout {
  /** How it moved, whether or not there is a reason. */
  figures: InsightMover | InsightMove | InsightWatched | null;
  mover: InsightMover | null;
  news: InsightStory[];
  comingUp: InsightStory[];
  sections: InsightSection[];
}

type Named = Pick<Instrument, 'kind' | 'symbol' | 'name'>;

/** What news pages leave off a company's name, as in Demo for Demo Technologies. */
const OFTEN_LEFT_OFF = /(?:\.com|[\s,]+(?:common stock|ordinary shares|holdings?|group|global|international|technolog(?:y|ies)|platforms|motors?|systems))$/i;
/** Written with a small letter in a sentence. Any other coin's name could be an ordinary word, such as near. */
const SMALL_LETTERS = new Set(['bitcoin', 'ethereum', 'solana', 'gold']);
/** Shorter ones, such as AI or IT, are ordinary words in capitals. */
const SHORTEST_TICKER = 3;
const SHORTEST_NAME = 3;

/** Null when it says nothing beyond the figures. Stories name no stock in a field of their own, so their words are searched. */
export function insightsAbout(insights: Insights, instrument: Named): InsightsAbout | null {
  const isIt = ({ symbol }: { symbol: string }) => symbol === instrument.symbol;
  const isNamedIn = nameFinder(instrument);
  const pick = (stories: readonly InsightStory[]) => stories.filter(({ title, more }) => isNamedIn(`${title}\n${more}`));
  const mover = insights.movers.find(isIt) ?? null;
  const [news, comingUp] = [pick(insights.news), pick(insights.comingUp)];
  // In an extra part, a line with no link is about the part itself, such as what it left out.
  const sections = insights.sections
    .map(({ title, stories }) => ({ title, stories: pick(stories.filter(({ link }) => link !== null)) }))
    .filter(({ stories }) => stories.length > 0);
  if (!mover && news.length + comingUp.length + sections.length === 0) return null;
  return { figures: mover ?? insights.others.find(isIt) ?? insights.watching.find(isIt) ?? null, mover, news, comingUp, sections };
}

/** Finds the ticker or the name as whole words. */
function nameFinder({ kind, symbol, name }: Named): (words: string) => boolean {
  const ticker = symbol.length >= SHORTEST_TICKER
    ? wholeWord(symbol, 'u')
    // Only where it must be a ticker: $AI, (AI) or (NYSE: AI).
    : new RegExp(`\\$${escaped(symbol)}(?![\\p{L}\\p{N}])|\\((?:[^()]*[:\\s])?${escaped(symbol)}\\)`, 'u');
  // An exchange rate's name is only words such as "US dollars".
  const names = kind === 'currency' || name === symbol ? [] : [...new Set([companyName(name), shortName(name)])].filter((each) => each.length >= SHORTEST_NAME);
  const finders = names.map((each) => ({ first: each.charAt(0), isSmall: kind === 'crypto' && SMALL_LETTERS.has(each.toLowerCase()), pattern: wholeWord(each, 'giu') }));
  return (words) => ticker.test(words) || finders.some(({ first, isSmall, pattern }) =>
    // A capital tells the company Target from a price target.
    [...words.matchAll(pattern)].some(([, found = '']) => isSmall || found.startsWith(first) || found.charAt(0) !== found.charAt(0).toLowerCase()));
}

function shortName(name: string): string {
  let short = companyName(name);
  while (OFTEN_LEFT_OFF.test(short)) short = companyName(short.replace(OFTEN_LEFT_OFF, ''));
  return short;
}

const wholeWord = (word: string, flags: string) => new RegExp(`(?:^|[^\\p{L}\\p{N}])(${escaped(word).replace(/\s+/g, '\\s+')})(?![\\p{L}\\p{N}])`, flags);

const escaped = (word: string) => word.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
