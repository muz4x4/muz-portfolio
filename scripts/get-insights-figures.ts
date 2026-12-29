/**
 * Gets the prices for an Insights page and does its sums, for an assistant that writes one. It saves the
 * figures for `check-insights.ts` and prints a short list, with new headlines on the biggest moves.
 * Only symbols are sent, never units or costs. What it saves and prints is personal data, so never keep it
 * in this repo. Nothing has to be installed first.
 *
 *   node scripts/get-insights-figures.ts <figures.json> <holdings as of, in UTC> DEMO1:100:1500 coin:BTC:0.1:9000 --watch DEMO3 coin:SOL AUD/USD
 *
 * The prices and headlines come from Yahoo. It needs no account, but nobody promises that this keeps working.
 */
import { writeFile } from 'node:fs/promises';
import { expectedSession, followedFrom, percentInWords, recentHeadlines, workOut, type Figures, type Headline, type Price } from './insightsFigures.ts';

interface Chart {
  meta: {
    currency: string;
    regularMarketPrice: number;
    regularMarketTime: number;
    exchangeTimezoneName: string;
    currentTradingPeriod: { regular: { start: number; end: number } };
  };
  timestamp: number[];
  indicators: { quote: [{ close: (number | null)[] }] };
}

const DAY = 86_400;
/** A price this old during trading hours means that the market is closed for the day. */
const QUIET = 1_800;
const NEW_YORK = 'America/New_York';
const dayIn = (timeZone: string, seconds: number) => new Date(seconds * 1000).toLocaleDateString('en-CA', { timeZone });
const isRate = (symbol: string) => symbol.includes('/');

async function yahoo(path: string): Promise<unknown> {
  const response = await fetch(`https://query1.finance.yahoo.com/${path}`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`Yahoo answered ${response.status}`);
  return response.json();
}

async function chart(symbol: string, interval: '1d' | '1h'): Promise<Chart> {
  const { chart: { result } } = await yahoo(`v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=${interval}`) as { chart: { result: [Chart] } };
  return result[0];
}

function closesBefore({ timestamp, indicators }: Chart, isBefore: (seconds: number) => boolean): number {
  const close = indicators.quote[0].close.findLast((value, index) => value !== null && isBefore(timestamp[index] ?? Infinity));
  if (close == null) throw new Error('no earlier price');
  return close;
}

/** Yahoo writes a share class with a dash, and an exchange rate without its slash. */
function yahooSymbol(symbol: string): string {
  if (isRate(symbol)) return `${symbol.replace('/', '')}=X`;
  return /\.[A-Z]$/.test(symbol) ? symbol.replace('.', '-') : symbol;
}

async function stockPrice(symbol: string): Promise<Price & { day: string }> {
  const found = await chart(yahooSymbol(symbol), '1d');
  const { currency, regularMarketPrice, regularMarketTime, exchangeTimezoneName: zone } = found.meta;
  const day = dayIn(zone, regularMarketTime);
  return { currency, now: regularMarketPrice, before: closesBefore(found, (seconds) => dayIn(zone, seconds) < day), day };
}

async function coinPrice(symbol: string): Promise<Price> {
  // Gold is a coin in the app. This one stands for an ounce of it, and trades all day.
  const found = await chart(`${symbol === 'XAU' ? 'PAXG' : symbol}-USD`, '1h');
  const { currency, regularMarketPrice, regularMarketTime } = found.meta;
  // Each time is when the hour starts, and its price is when the hour ends.
  return { currency, now: regularMarketPrice, before: closesBefore(found, (seconds) => seconds + 3_600 <= regularMarketTime - DAY) };
}

const [path, asOf = '', ...words] = process.argv.slice(2);
const split = words.includes('--watch') ? words.indexOf('--watch') : words.length;
const holdingsAsOf = new Date(asOf);
if (!path || Number.isNaN(holdingsAsOf.getTime()) || !asOf.endsWith('Z')) {
  console.error('Give a path for the figures, when the holdings were written, such as 2026-01-31T09:05Z, and what is held and watched.');
  process.exit(2);
}
const followed = followedFrom(words.slice(0, split), words.slice(split + 1));
const prices = new Map<string, Price>();
const rates = new Map<string, number>();
const missing: string[] = [];

const [index, nasdaq, bitcoin] = await Promise.all([chart('^GSPC', '1d'), stockPrice('^IXIC'), coinPrice('BTC')]);
const session = dayIn(NEW_YORK, index.meta.regularMarketTime);
const { start, end } = index.meta.currentTradingPeriod.regular;
const now = Date.now() / 1000;
const isOpen = now >= start && now < end && now - index.meta.regularMarketTime < QUIET;
await Promise.all(followed.map(async ({ symbol, isCoin }) => {
  try {
    const price = isCoin ? await coinPrice(symbol) : await stockPrice(symbol);
    if ('day' in price && price.day !== session && price.currency === 'USD' && !isRate(symbol)) throw new Error(`last traded on ${price.day}`);
    prices.set(symbol, price);
  } catch (error) {
    missing.push(`${symbol} (${error instanceof Error ? error.message : String(error)})`);
  }
}));
await Promise.all([...new Set([...prices.values()].map(({ currency }) => currency))].filter((currency) => currency !== 'AUD').map(async (currency) => {
  rates.set(currency, (await chart(`${currency}AUD=X`, '1d')).meta.regularMarketPrice);
}));

const moveOf = ({ now: price, before }: Pick<Price, 'now' | 'before'>) => percentInWords((price / before - 1) * 100);
const figures: Figures = {
  market: isOpen ? 'open' : 'closed',
  holdingsAsOf: `${holdingsAsOf.toISOString().slice(0, 19)}Z`,
  ...workOut(followed.filter(({ symbol }) => prices.has(symbol)), prices, rates),
  markets: [
    { name: 'S&P 500', text: moveOf({ now: index.meta.regularMarketPrice, before: closesBefore(index, (seconds) => dayIn(NEW_YORK, seconds) < session) }) },
    { name: 'Nasdaq', text: moveOf(nasdaq) },
    { name: 'Bitcoin', text: `about US$${(Math.round(bitcoin.now / 100) * 100).toLocaleString('en-AU')}` },
  ],
};
await writeFile(path, JSON.stringify(figures));

const expected = expectedSession(new Date());
const holiday = session < expected ? ` The market was closed for a holiday on ${expected}.` : '';
console.log(`US market ${figures.market}. Newest session ${session}${session === dayIn(NEW_YORK, now) ? ', today in New York' : ''}.${holiday}`);
console.log(`My shares ${percentInWords(figures.shares.percent)}, $${figures.shares.change}. ${figures.markets.map(({ name, text }) => `${name} ${text}`).join(', ')}, ${moveOf(bitcoin)} in 24 hours.`);
const lines = [
  ...figures.held.map(({ symbol, percent, change }) => ({ symbol, percent, more: `, $${change}` })),
  ...figures.watching.map(({ symbol, percent }) => ({ symbol, percent, more: ', watched' })),
].sort((a, b) => Math.abs(b.percent) - Math.abs(a.percent));
for (const { symbol, percent, more } of lines) console.log(`${symbol} ${percentInWords(percent)}${more}`);
if (missing.length > 0) console.log(`No price, so left out: ${missing.join(', ')}`);

// Yahoo's news goes by stock, so it has little on coins and rates.
const stocks = new Set(followed.filter(({ symbol, isCoin }) => !isCoin && !isRate(symbol)).map(({ symbol }) => symbol));
const isStock = ({ symbol }: { symbol: string }) => stocks.has(symbol);
// The biggest by percent, then by dollars.
const topics = new Set([...lines.filter(isStock).slice(0, 4), ...figures.held.filter(isStock).slice(0, 2)].map(({ symbol }) => symbol));
console.log('Headlines, in UTC:');
const headlines = await Promise.all([...topics, '^GSPC'].map(async (topic) => {
  const name = topic === '^GSPC' ? 'The market' : topic;
  try {
    const { news } = await yahoo(`v1/finance/search?q=${encodeURIComponent(topic)}&newsCount=10&quotesCount=0`) as { news: Headline[] };
    return [`${name}:`, ...recentHeadlines(news, now, 8)];
  } catch {
    return [`${name}: none could be read`];
  }
}));
for (const line of new Set(headlines.flat())) console.log(line);
