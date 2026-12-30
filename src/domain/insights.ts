import type { Timestamp } from './types';

/** The headings of the Insights sheet, in order. */
export const INSIGHTS_COLUMNS = ['version', 'key', 'contents'] as const;
export type InsightsRow = Record<(typeof INSIGHTS_COLUMNS)[number], string>;

export type MarketState = 'open' | 'closed';

/** Something to read, opened for more. */
export interface InsightStory {
  title: string;
  /** For what is coming up: the day and time, in words. */
  when: string | null;
  more: string;
  link: InsightLink | null;
}

export interface InsightLink {
  /** Who published it. */
  title: string;
  url: string;
}

/** A stock's move that day, in the home currency. */
export interface InsightMove {
  symbol: string;
  percent: number;
  change: number;
}

/** Something the user only follows, so it has no effect on them in dollars. */
export interface InsightWatched {
  symbol: string;
  percent: number;
  /** In its own currency, in words. */
  price: string;
}

/** Something held or watched that is worth a line of its own. */
export interface InsightMover extends Omit<InsightMove, 'change'> {
  /** Null when it is only watched. */
  change: number | null;
  reason: string;
  more: string;
  /** Since the user bought it. */
  profit: { amount: number; percent: number } | null;
  link: InsightLink | null;
}

/** A part with a heading of its own. */
export interface InsightSection {
  title: string;
  stories: InsightStory[];
}

/** One market summary, written by an assistant the user has chosen. */
export interface Insights {
  writtenAt: Timestamp;
  market: MarketState;
  /** When the app last told the assistant what the user holds. */
  holdingsAt: Timestamp;
  shares: { change: number; percent: number };
  summary: string;
  /** Such as an index and how it moved, in words. */
  markets: { name: string; text: string }[];
  /** The biggest move first, held and watched together. */
  movers: InsightMover[];
  /** Every other stock held. */
  others: InsightMove[];
  /** The whole watchlist, movers included. */
  watching: InsightWatched[];
  news: InsightStory[];
  comingUp: InsightStory[];
  /** Extra parts that only some tasks write, such as one on a newsletter's emails. */
  sections: InsightSection[];
}

/** Raise it when the contents change, because rows can wait in the sheet across an update. */
const VERSION = '1';
/** Google Sheets allows 50,000 characters in a cell. */
const MOST_CHARACTERS = 50_000;
const MOST_ITEMS = 60;
const LINE = 160;
const PARAGRAPH = 1_200;
/** A clock may be a little fast, but one far ahead would hide every later summary. */
const CLOCK_SLACK = 10 * 60_000;
const DATE_TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?Z$/;

/**
 * Reads a row of the sheet, or throws an error that says what is wrong with it. Its words come from news
 * pages and anyone who can write to the sheet, so they are only ever plain text, and a row with any
 * fault is refused whole.
 */
export function openInsightsRow({ version, key, contents = '' }: Partial<Record<string, string>>): Insights {
  if (version !== VERSION) throw new Error(`version must be ${VERSION}`);
  if (contents.length > MOST_CHARACTERS) throw new Error('contents is too long');
  let value: unknown;
  try {
    value = JSON.parse(contents);
  } catch {
    throw new Error('contents isn’t complete JSON');
  }
  const insights = readContents(value);
  if (key !== keyOf(insights)) throw new Error(`key must be ${keyOf(insights)}`);
  return insights;
}

/** Checks what an assistant wrote and turns it into a row. Throws, saying what is wrong, if the app would refuse it. */
export function toInsightsRow(value: unknown): InsightsRow {
  const row = { version: VERSION, key: keyOf(readContents(value)), contents: JSON.stringify(value) };
  openInsightsRow(row);
  return row;
}

/** The newest row that can be used, or null. */
export function newestInsights(rows: readonly Partial<Record<string, string>>[], now: Timestamp): { row: InsightsRow; insights: Insights } | null {
  let newest: { row: InsightsRow; insights: Insights } | null = null;
  for (const row of rows) {
    try {
      const insights = openInsightsRow(row);
      if (insights.writtenAt > now + CLOCK_SLACK || (newest && insights.writtenAt <= newest.insights.writtenAt)) continue;
      newest = { row: { version: row['version'] ?? '', key: row['key'] ?? '', contents: row['contents'] ?? '' }, insights };
    } catch {
      // Half written, or not one of ours. The last good one stays.
    }
  }
  return newest;
}

/** Starts with a word, so Google Sheets can't turn it into a date. */
const keyOf = ({ writtenAt }: Insights) => `insights:${new Date(writtenAt).toISOString()}`;

function readContents(value: unknown): Insights {
  const all = record(value, 'contents');
  const { market } = all;
  if (market !== 'open' && market !== 'closed') throw new Error('market must be "open" or "closed"');
  const shares = record(all['shares'], 'shares');
  const insights: Insights = {
    writtenAt: moment(all['written'], 'written'),
    market,
    holdingsAt: moment(all['holdingsAsOf'], 'holdingsAsOf'),
    shares: { change: number(shares['change'], 'shares.change'), percent: number(shares['percent'], 'shares.percent') },
    summary: text(all['summary'], 'summary', PARAGRAPH),
    markets: list(all['markets'], 'markets', (item, at) => ({ name: text(item['name'], `${at}.name`), text: text(item['text'], `${at}.text`) })),
    movers: list(all['movers'], 'movers', readMover).sort((a, b) => Math.abs(b.percent) - Math.abs(a.percent)),
    others: list(all['others'], 'others', readMove),
    // Not in those written for 0.19.0.
    watching: list(all['watching'] ?? [], 'watching', readWatched),
    news: list(all['news'], 'news', readStory),
    comingUp: list(all['comingUp'], 'comingUp', readStory),
    sections: list(all['sections'] ?? [], 'sections', readSection),
  };
  checkSums(insights);
  return insights;
}

/** An assistant can get a sum wrong, and figures that don't add up are worse than none. */
function checkSums({ shares, movers, others, watching }: Insights): void {
  if (hasTwice([...movers, ...others]) || hasTwice(watching)) throw new Error('a stock is listed twice');
  const moves = [...movers, ...others].flatMap(({ symbol, percent, change }) => (change === null ? [] : [{ symbol, percent, change }]));
  const sum = moves.reduce((total, { change }) => total + change, 0);
  // Each may have been rounded to a dollar.
  if (Math.abs(sum - shares.change) > 1 + moves.length / 2) throw new Error(`shares.change is ${shares.change}, but the stocks add up to ${sum.toFixed(2)}`);
  for (const { symbol, percent, change } of [...moves, { symbol: 'shares', ...shares }]) {
    if (Math.abs(change) >= 1 && Math.abs(percent) >= 0.1 && change > 0 !== percent > 0) throw new Error(`${symbol}: percent and change point in different directions`);
  }
}

const hasTwice = (items: readonly { symbol: string }[]) => new Set(items.map(({ symbol }) => symbol)).size !== items.length;

function readWatched(item: Record<string, unknown>, at: string): InsightWatched {
  return { symbol: text(item['symbol'], `${at}.symbol`, 20), percent: number(item['percent'], `${at}.percent`), price: text(item['price'], `${at}.price`, 40) };
}

function readMove(item: Record<string, unknown>, at: string): InsightMove {
  return { symbol: text(item['symbol'], `${at}.symbol`, 20), percent: number(item['percent'], `${at}.percent`), change: number(item['change'], `${at}.change`) };
}

function readMover(item: Record<string, unknown>, at: string): InsightMover {
  const profit = item['profit'] == null ? null : record(item['profit'], `${at}.profit`);
  return {
    symbol: text(item['symbol'], `${at}.symbol`, 20),
    percent: number(item['percent'], `${at}.percent`),
    change: item['change'] === null ? null : number(item['change'], `${at}.change`),
    reason: text(item['reason'], `${at}.reason`),
    more: text(item['more'], `${at}.more`, PARAGRAPH),
    profit: profit && { amount: number(profit['amount'], `${at}.profit.amount`), percent: number(profit['percent'], `${at}.profit.percent`) },
    link: readLink(item['link'], `${at}.link`),
  };
}

function readStory(item: Record<string, unknown>, at: string): InsightStory {
  return {
    title: text(item['title'], `${at}.title`),
    when: item['when'] == null ? null : text(item['when'], `${at}.when`, 40),
    more: text(item['more'], `${at}.more`, PARAGRAPH),
    link: readLink(item['link'], `${at}.link`),
  };
}

function readSection({ title, stories }: Record<string, unknown>, at: string): InsightSection {
  return { title: text(title, `${at}.title`, 40), stories: list(stories, `${at}.stories`, readStory) };
}

/** Only an ordinary secure web address, because the user will tap it. */
function readLink(value: unknown, at: string): InsightLink | null {
  if (value == null) return null;
  const link = record(value, at);
  const title = text(link['title'], `${at}.title`, 60);
  const url = webAddress(text(link['url'], `${at}.url`, 2_000));
  if (url === null) throw new Error(`${at}.url must be an https address`);
  return { title, url };
}

function webAddress(address: string): string | null {
  try {
    const { protocol, username, password, hostname, href } = new URL(address);
    return protocol === 'https:' && username === '' && password === '' && hostname.includes('.') ? href : null;
  } catch {
    return null;
  }
}

/** Where Claude lists the user's scheduled tasks. */
export const CLAUDE_TASKS = 'https://claude.ai/code/routines';

/** The page of a scheduled task in Claude, tidied, or null if it is any other address. */
export function claudeAddress(address: string): string | null {
  const url = webAddress(address.trim());
  if (url === null) return null;
  const { host, origin, pathname } = new URL(url);
  return host === 'claude.ai' && pathname !== '/' && url.length <= 300 ? `${origin}${pathname}` : null;
}

function record(value: unknown, at: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error(`${at} must be an object`);
  return value as Record<string, unknown>;
}

function list<T>(value: unknown, at: string, read: (item: Record<string, unknown>, at: string) => T): T[] {
  if (!Array.isArray(value) || value.length > MOST_ITEMS) throw new Error(`${at} must be a list of at most ${MOST_ITEMS}`);
  return value.map((item, index) => read(record(item, `${at}[${index}]`), `${at}[${index}]`));
}

function number(value: unknown, at: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${at} must be a number`);
  return value;
}

function text(value: unknown, at: string, most = LINE): string {
  if (typeof value !== 'string' || value.trim() === '' || value.length > most) throw new Error(`${at} must be text of 1 to ${most} characters`);
  // Marks that turn text around could make a line read as something else.
  if (/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value.replaceAll('\n', ''))) throw new Error(`${at} has characters that can’t be shown`);
  return value.trim();
}

function moment(value: unknown, at: string): Timestamp {
  const time = typeof value === 'string' && DATE_TIME.test(value) ? Date.parse(value) : Number.NaN;
  if (Number.isNaN(time)) throw new Error(`${at} must be a UTC time such as 2026-01-31T21:15:00Z`);
  return time;
}
