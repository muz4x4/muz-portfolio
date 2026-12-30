/** The sums behind an Insights page, as plain functions, so an assistant doesn't write them again for each one. */

/** What the user holds or watches, as an assistant read it from `Portfolio summary.txt`. */
export interface Followed {
  symbol: string;
  isCoin: boolean;
  /** Null when it is only watched. Cost is the total paid, in Australian dollars. */
  held: { units: number; cost: number } | null;
}

export interface Price {
  currency: string;
  now: number;
  /** At the previous close, or 24 hours ago for a coin. */
  before: number;
}

export interface Move { symbol: string; percent: number; change: number; profit: { amount: number; percent: number } | null }

export interface Figures {
  market: 'open' | 'closed';
  holdingsAsOf: string;
  shares: { change: number; percent: number };
  markets: { name: string; text: string }[];
  held: Move[];
  watching: { symbol: string; percent: number; price: string }[];
}

const HOME = 'AUD';
const NUMBER = /^\d+(\.\d+)?$/;

/** Reads `DEMO1:100:1500` (units and cost), or `DEMO1` for something only watched. A coin starts with `coin:`. */
export function readFollowed(words: readonly string[]): Followed[] {
  return words.map((word) => {
    const isCoin = word.startsWith('coin:');
    const [symbol = '', units, cost, ...rest] = (isCoin ? word.slice(5) : word).split(':');
    if (!/^[\w.^=/-]+$/.test(symbol) || rest.length > 0) throw new Error(`Can’t read ${word}`);
    if (units === undefined) return { symbol, isCoin, held: null };
    if (!NUMBER.test(units) || cost === undefined || !NUMBER.test(cost)) throw new Error(`${symbol} needs units and cost as plain numbers, such as ${symbol}:100:1500`);
    return { symbol, isCoin, held: { units: Number(units), cost: Number(cost) } };
  });
}

/** Everything to look up, each once. The app can watch a coin in two currencies, and Insights shows it in US dollars. */
export function followedFrom(held: readonly string[], watched: readonly string[]): Followed[] {
  const all = [...readFollowed(held)];
  for (const item of readFollowed(watched)) if (item.held || !all.some((other) => !other.held && other.symbol === item.symbol && other.isCoin === item.isCoin)) all.push(item);
  for (const { symbol, isCoin } of all) {
    // One would get the other's price.
    if (all.some((other) => other.symbol === symbol && other.isCoin !== isCoin)) throw new Error(`${symbol} is both a stock and a coin. Leave one out, and say so in the summary`);
  }
  return all;
}

/** `rates` holds how many Australian dollars one of each currency buys. Anything without a price must be left out before this. */
export function workOut(followed: readonly Followed[], prices: ReadonlyMap<string, Price>, rates: ReadonlyMap<string, number>): Pick<Figures, 'shares' | 'held' | 'watching'> {
  const held: Move[] = [];
  const watching: Figures['watching'] = [];
  let change = 0;
  let before = 0;
  for (const { symbol, held: holding } of followed) {
    const price = prices.get(symbol);
    if (!price) throw new Error(`${symbol} has no price`);
    const percent = round((price.now / price.before - 1) * 100, 1);
    if (!holding) {
      watching.push({ symbol, percent, price: inWords(price.now, price.currency) });
      continue;
    }
    const rate = price.currency === HOME ? 1 : rates.get(price.currency);
    if (rate === undefined) throw new Error(`No exchange rate for ${price.currency}`);
    const { units, cost } = holding;
    const own = units * (price.now - price.before) * rate;
    const profit = units * price.now * rate - cost;
    change += own;
    before += units * price.before * rate;
    held.push({ symbol, percent, change: round(own, 0), profit: cost > 0 ? { amount: round(profit, 0), percent: round((profit / cost) * 100, 1) } : null });
  }
  held.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  return { shares: { change: round(change, 0), percent: before > 0 ? round((change / before) * 100, 1) : 0 }, held, watching };
}

/** The day in New York whose session should be the newest, if no day were a holiday. */
export function expectedSession(now: Date): string {
  // Yahoo needs a few minutes after the opening at 9:30.
  const opened = new Date(now.getTime() - (9 * 60 + 45) * 60_000);
  for (;;) {
    const day = opened.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
    if (![0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay())) return day;
    opened.setTime(opened.getTime() - 86_400_000);
  }
}

export interface Headline { title: string; publisher: string; link: string; providerPublishTime: number }

const RECENT = 30 * 3_600;

/** Headlines new enough to explain the last session, one line each. Older ones are mostly about something else. */
export function recentHeadlines(news: readonly Headline[], nowSeconds: number, most: number): string[] {
  return news
    .filter(({ providerPublishTime, link }) => nowSeconds - providerPublishTime < RECENT && link.startsWith('https://'))
    .slice(0, most)
    .map(({ title, publisher, link, providerPublishTime }) => {
      const time = new Date(providerPublishTime * 1000).toISOString().slice(5, 16).replace('T', ' ');
      return `  ${time} ${publisher}: ${title} ${link}`.replace(/[\p{Cc}\u2028\u2029]+/gu, ' ');
    });
}

/** Puts the figures beside the words an assistant wrote, in the layout that `domain/insights.ts` reads. */
export function joinWords(words: unknown, figures: Figures, written: Date): Record<string, unknown> {
  const { summary, movers, news, comingUp, sections } = words as Record<string, unknown>;
  if (!Array.isArray(movers)) throw new Error('movers must be a list');
  const { market, holdingsAsOf, shares, markets, held, watching } = figures;
  const told = (movers as Record<string, unknown>[]).map(({ symbol, reason, more, link }) => {
    const own = held.find((move) => move.symbol === symbol);
    const watched = watching.find((item) => item.symbol === symbol);
    if (!own && !watched) throw new Error(`${String(symbol)} isn’t in the figures`);
    return { symbol, percent: (own ?? watched)?.percent, change: own?.change ?? null, reason, more, profit: own?.profit ?? null, link: link ?? null };
  });
  const isTold = new Set(told.map(({ symbol }) => symbol));
  return {
    written: `${written.toISOString().slice(0, 19)}Z`, market, holdingsAsOf, shares, summary, markets, movers: told,
    others: held.filter(({ symbol }) => !isTold.has(symbol)).map(({ symbol, percent, change }) => ({ symbol, percent, change })),
    watching, news, comingUp, ...(sections == null ? {} : { sections: withPlainLinks(sections, written) }),
  };
}

/** The first moment that X counts from, in milliseconds. A post's number holds its time above its last 22 bits. */
const X_STARTS = 1_288_834_974_657;
/** Search finds posts of any age, and its results don't say when. */
const OLDEST_POST = 36 * 3_600_000;

/** An email in Gmail is named after the "#". Without the rest of the address, which can hold the user's own. */
const GMAIL = /^https:\/\/mail\.google\.com\/mail\/#(?:all|trash)\/[0-9a-f]+$/;

/**
 * A link in an email often ends in a code that signs in whoever has it, so everything after the page's own
 * address goes. Throws for any other link to Gmail, and for a post on X that is too old, or whose link isn't to one post.
 */
function withPlainLinks(sections: unknown, now: Date): unknown {
  return JSON.parse(JSON.stringify(sections), (key, value: unknown) => {
    if (key !== 'url' || typeof value !== 'string') return value;
    if (GMAIL.test(value)) return value;
    if (value.startsWith('https://mail.google.com/')) throw new Error(`${value} must be https://mail.google.com/mail/#all/ and the email’s ID`);
    const url = value.replace(/[?#].*$/su, '');
    if (/^https:\/\/([\w-]+\.)?(x|twitter)\.com(\/|$)/i.test(url)) {
      const post = /\/status\/(\d+)$/.exec(url)?.[1];
      if (post === undefined) throw new Error(`${url} isn’t a link to one post on X`);
      const age = now.getTime() - (Number(BigInt(post) >> 22n) + X_STARTS);
      if (age > OLDEST_POST) throw new Error(`${url} was posted ${Math.round(age / 3_600_000)} hours ago, which is too old`);
    }
    return url;
  });
}

/** Such as −0.3%, with a real minus sign, for the words the app shows as they are. */
export const percentInWords = (percent: number) => `${percent > 0 ? '+' : percent < 0 ? '−' : ''}${Math.abs(percent).toFixed(1)}%`;

export function inWords(price: number, currency: string): string {
  const digits = price < 1 ? 4 : 2;
  const amount = price.toLocaleString('en-AU', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return currency === HOME ? `$${amount}` : currency === 'USD' ? `US$${amount}` : `${currency} ${amount}`;
}

function round(value: number, digits: number): number {
  const scale = 10 ** digits;
  // Adding 0 turns −0 into 0.
  return Math.round(value * scale) / scale + 0;
}
