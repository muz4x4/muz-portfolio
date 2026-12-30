/**
 * Gets the prices behind Trends and does the sums, for an assistant that writes them. It saves the figures
 * for `check-trends.ts` and prints a short list. Only symbols are sent. What it saves and prints is
 * personal data, so never keep it in this repo. Nothing has to be installed first.
 *
 *   node scripts/get-trend-figures.ts <figures.json> <week or month> DEMO1 coin:BTC --ideas XLU:2027-01-02 --signs helping:2027-01-02
 *
 * An idea is the fund or index that stands for it, and the day it was written.
 */
import { writeFile } from 'node:fs/promises';
import { percentInWords, readFollowed } from './insightsFigures.ts';
import { changesOf, changeSince, fromAverage, markIdea, markSigns, sharesToLookUp, type Close, type TrendFigures } from './trendFigures.ts';
import { coinSymbol, isRate, priceChart, yahooSymbol } from './yahoo.ts';

const MARKET = '^GSPC';
const MARKETS = [['S&P 500', MARKET], ['Rest of the world', 'VXUS'], ['Nasdaq 100', '^NDX'], ['Chip makers', 'SMH'], ['Bitcoin', 'BTC-USD'], ['US dollar', 'DX-Y.NYB']] as const;
const DAY = 86_400;

async function closes(symbol: string): Promise<Close[]> {
  const { meta, timestamp, indicators } = await priceChart(symbol, '2y', '1d');
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: meta.exchangeTimezoneName });
  return indicators.quote[0].close.flatMap((price, index) => (price === null ? [] : [{ date: day.format((timestamp[index] ?? 0) * 1000), price }]));
}

const [path, kind, ...words] = process.argv.slice(2);
if (!path || (kind !== 'week' && kind !== 'month')) {
  console.error('Give a path for the figures, week or month, and what is held.');
  process.exit(2);
}
const parts: Record<string, string[]> = { held: [], ideas: [], signs: [] };
let part = 'held';
for (const word of words) {
  if (word.startsWith('--')) part = word.slice(2);
  else if (parts[part]) parts[part]?.push(word);
  else throw new Error(`Can’t read --${part}`);
}
const dated = (word: string) => {
  const [, name = '', since = ''] = /^(.+):(\d{4}-\d\d-\d\d)$/.exec(word) ?? [];
  if (!name) throw new Error(`Can’t read ${word}. It needs a day, such as XLU:2027-01-02`);
  return { name, since };
};
// Units and costs aren't needed, and any that were given stay here.
const held = readFollowed(parts['held'] ?? []).filter(({ symbol }) => !isRate(symbol));
const missing: string[] = [];

/** Leaves out anything without prices, and says so. */
async function each<T, R>(items: readonly T[], nameOf: (item: T) => string, work: (item: T) => Promise<R>): Promise<R[]> {
  const found = await Promise.all(items.map(async (item) => {
    try {
      return [await work(item)];
    } catch (error) {
      missing.push(`${nameOf(item)} (${error instanceof Error ? error.message : String(error)})`);
      return [];
    }
  }));
  return found.flat();
}

/** The change since seven days before the last price. */
const weekOf = (prices: readonly Close[]) => changeSince(prices, new Date(Date.parse(prices.at(-1)?.date ?? '') - 7 * DAY * 1000).toISOString().slice(0, 10)) ?? 0;

const market = await closes(MARKET);
const marketSince = (since: string) => changeSince(market, since) ?? 0;
const [markets, shares, checks] = await Promise.all([
  each(MARKETS, ([name]) => name, async ([name, symbol]) => ({ name, prices: symbol === MARKET ? market : await closes(symbol) })),
  each(held, ({ symbol }) => symbol, async ({ symbol, isCoin }) => {
    const prices = await closes(isCoin ? coinSymbol(symbol) : yahooSymbol(symbol));
    return { symbol, prices, week: weekOf(prices) };
  }),
  each((parts['ideas'] ?? []).map(dated), ({ name }) => name, async ({ name, since }) => {
    const change = changeSince(await closes(name), since);
    if (change === null) throw new Error('no price that far back');
    return { yardstick: name, since, change, result: markIdea(change, marketSince(since)) };
  }),
]);
const signs = (parts['signs'] ?? []).map(dated).map(({ name, since }) => ({ yardstick: null, since, result: markSigns(name, marketSince(since)) }));

const figures: TrendFigures = {
  kind,
  markets: markets.map(({ name, prices }) => ({ name, changes: changesOf(prices) })),
  shares: shares.map(({ symbol, prices }) => ({ symbol, changes: changesOf(prices) })),
  lookUp: sharesToLookUp(kind, shares),
  checks: [...signs, ...checks.map(({ yardstick, since, result }) => ({ yardstick, since, result }))],
};
await writeFile(path, JSON.stringify(figures));

const inWords = (change: number | null) => (change === null ? 'n/a' : percentInWords(change));
const line = (name: string, prices: readonly Close[]) => {
  const { month, quarter, half, year } = changesOf(prices);
  return `${name}: ${[month, quarter, half, year].map(inWords).join(', ')}, ${inWords(fromAverage(prices))} from its 200-day average, last week ${percentInWords(weekOf(prices))}`;
};
console.log(`Prices to ${market.at(-1)?.date}. Moves over 1, 3, 6 and 12 months:`);
for (const { name, prices } of markets) console.log(line(name, prices));
console.log('What I hold:');
for (const { symbol, prices } of shares) console.log(line(symbol, prices));
if (kind === 'month') {
  console.log('Economy, from the US Federal Reserve’s data service (https://fred.stlouisfed.org):');
  for (const each of await Promise.all(economy().map(readSeries))) console.log(each);
}
for (const { yardstick, since, change, result } of checks) console.log(`Idea ${yardstick}, since ${since}: ${percentInWords(change)}, against ${percentInWords(marketSince(since))} for the S&P 500. Marked ${result}.`);
for (const { since, result } of signs) console.log(`Signs, since ${since}: the S&P 500 moved ${percentInWords(marketSince(since))}. Marked ${result}.`);
if (missing.length > 0) console.log(`No price, so left out: ${missing.join(', ')}`);
console.log(`Look up: ${figures.lookUp.join(', ') || 'none, because nothing moved enough'}`);
type Series = [id: string, name: string, how: 'level' | 'growth'];

/** Each is free and needs no key. */
function economy(): Series[] {
  return [
    ['M2SL', 'US money supply (M2)', 'growth'], ['WALCL', 'Federal Reserve’s balance sheet', 'growth'], ['DFF', 'Federal Reserve’s interest rate', 'level'],
    ['DGS10', 'US 10-year bond yield', 'level'], ['DTWEXBGS', 'US dollar against its trading partners', 'growth'], ['CPIAUCSL', 'US consumer prices', 'growth'], ['UNRATE', 'US unemployment', 'level'],
  ];
}

async function readSeries([id, name, how]: Series): Promise<string> {
  try {
    const from = new Date(Date.now() - 500 * DAY * 1000).toISOString().slice(0, 10);
    const response = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${from}`, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(`answered ${response.status}`);
    const values = (await response.text()).trim().split('\n').slice(1).flatMap((row) => {
      const [date = '', value = ''] = row.split(',');
      return value.trim() === '' || Number.isNaN(Number(value)) ? [] : [{ date, price: Number(value) }];
    });
    const [last, { half, year }] = [values.at(-1), changesOf(values)];
    if (how === 'growth') return `${name}: ${inWords(half)} in 6 months, ${inWords(year)} in 12, to ${last?.date}`;
    const before = (months: number) => values.findLast(({ date }) => Date.parse(date) <= Date.parse(last?.date ?? '') - months * 30.4 * DAY * 1000)?.price;
    return `${name}: ${last?.price}%, from ${before(6)}% 6 months ago and ${before(12)}% 12 months ago, to ${last?.date}`;
  } catch (error) {
    return `${name}: couldn’t be read (${error instanceof Error ? error.message : String(error)})`;
  }
}
