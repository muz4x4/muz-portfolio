import { CLOCK_SLACK, MOST_CHARACTERS, type InsightsRow } from './insights.ts';
import type { IsoDate, Timestamp } from './types';
import { list, moment, number, PARAGRAPH, readLink, record, text, type InsightLink } from './writtenValues.ts';

/** `week` covers one to three months. `month` is the longer look, over six to twelve. */
export type TrendsKind = 'week' | 'month';

/** How far a price has moved, in percent. Null where its history is too short. */
export interface TrendChanges {
  month: number | null;
  quarter: number | null;
  half: number | null;
  year: number | null;
}

export interface TrendTopic {
  /** Such as the US economy. */
  title: string;
  direction: 'up' | 'down' | 'mixed';
  more: string;
  /** What would show that this is wrong. */
  wrongIf: string;
  link: InsightLink | null;
}

export interface TrendNote {
  reason: string;
  more: string;
  link: InsightLink | null;
}

/** Something in the background, such as the money supply, and what it means for shares now. */
export interface TrendSign {
  title: string;
  reading: 'helping' | 'neutral' | 'hurting';
  more: string;
  /** Why some experts give it little weight. */
  against: string;
  link: InsightLink | null;
}

/** A trend worth looking into. Never a share to buy. */
export interface TrendIdea {
  title: string;
  evidence: string;
  against: string;
  /** How much of it the market has probably counted already. */
  priced: string;
  watchFor: string;
  /** A fund or index that stands for it, so a later look can check it by its price. */
  yardstick: string;
  link: InsightLink | null;
}

/** How something said in an earlier month has gone. */
export interface TrendCheck {
  title: string;
  /** The day it was said. */
  since: IsoDate;
  /** What its price was checked against. Null for the signs, which are checked together. */
  yardstick: string | null;
  result: 'right' | 'wrong' | 'unclear';
  more: string;
}

export interface Trends {
  kind: TrendsKind;
  writtenAt: Timestamp;
  summary: string;
  markets: { name: string; changes: TrendChanges }[];
  topics: TrendTopic[];
  /** Everything held. A week's look explains only those that moved most. */
  shares: { symbol: string; changes: TrendChanges; note: TrendNote | null }[];
  /** These three come only with the longer look. */
  signs: TrendSign[];
  ideas: TrendIdea[];
  checks: TrendCheck[];
}

export interface TrendShare {
  symbol: string;
  changes: TrendChanges;
  /** The newest there is, which can be older than the figures. */
  note: (TrendNote & { writtenAt: Timestamp }) | null;
}

/** Several looks put together. */
export interface TrendsView {
  newest: Trends;
  /** The last longer look, unless its row has been written over. */
  month: Trends | null;
  shares: TrendShare[];
}

const VERSION = '1';
/** Enough to reach back past the last longer look, with up to four weekly ones since. */
export const MOST_TRENDS = 6;
const SHORT = 40;

/** Reads a row of the Insights sheet that holds trends, or throws an error that says what is wrong with it. */
export function openTrendsRow({ version, key, contents = '' }: Partial<Record<string, string>>): Trends {
  if (version !== VERSION) throw new Error(`version must be ${VERSION}`);
  if (contents.length > MOST_CHARACTERS) throw new Error('contents is too long');
  let value: unknown;
  try {
    value = JSON.parse(contents);
  } catch {
    throw new Error('contents isn’t complete JSON');
  }
  const trends = readContents(value);
  if (key !== keyOf(trends)) throw new Error(`key must be ${keyOf(trends)}`);
  return trends;
}

/** Checks what an assistant wrote and turns it into a row. Throws, saying what is wrong, if the app would refuse it. */
export function toTrendsRow(value: unknown): InsightsRow {
  const row = { version: VERSION, key: keyOf(readContents(value)), contents: JSON.stringify(value) };
  openTrendsRow(row);
  return row;
}

/** The rows that hold good trends, each once, newest first. */
export function trendsRows(rows: readonly Partial<Record<string, string>>[], now: Timestamp): InsightsRow[] {
  const found = new Map<string, { row: InsightsRow; writtenAt: Timestamp }>();
  for (const row of rows) {
    // Most rows are summaries, so this saves reading them.
    if (!row['key']?.startsWith(KEY)) continue;
    try {
      const { writtenAt } = openTrendsRow(row);
      if (writtenAt <= now + CLOCK_SLACK) found.set(row['key'], { row: { version: row['version'] ?? '', key: row['key'], contents: row['contents'] ?? '' }, writtenAt });
    } catch {
      // Half written, or not one of ours.
    }
  }
  return [...found.values()].sort((a, b) => b.writtenAt - a.writtenAt).slice(0, MOST_TRENDS).map(({ row }) => row);
}

/** Null when there are none. `rows` are as `trendsRows` gives them. */
export function trendsView(rows: readonly InsightsRow[]): TrendsView | null {
  const all = rows.map(openTrendsRow);
  const [newest] = all;
  if (!newest) return null;
  return {
    newest,
    month: all.find(({ kind }) => kind === 'month') ?? null,
    shares: newest.shares.map(({ symbol, changes }) => {
      for (const { writtenAt, shares } of all) {
        const note = shares.find((share) => share.symbol === symbol)?.note;
        if (note) return { symbol, changes, note: { ...note, writtenAt } };
      }
      return { symbol, changes, note: null };
    }),
  };
}

const KEY = 'trends-';
/** Starts with a word, so Google Sheets can't turn it into a date. */
const keyOf = ({ kind, writtenAt }: Trends) => `${KEY}${kind}:${new Date(writtenAt).toISOString()}`;

function readContents(value: unknown): Trends {
  const all = record(value, 'contents');
  const trends: Trends = {
    kind: oneOf(all['kind'], 'kind', ['week', 'month']),
    writtenAt: moment(all['written'], 'written'),
    summary: text(all['summary'], 'summary', PARAGRAPH),
    markets: list(all['markets'], 'markets', (item, at) => ({ name: text(item['name'], `${at}.name`, SHORT), changes: readChanges(item['changes'], `${at}.changes`) })),
    topics: list(all['topics'], 'topics', (item, at) => ({
      ...titled(item, at), direction: oneOf(item['direction'], `${at}.direction`, ['up', 'down', 'mixed']), wrongIf: paragraph(item, 'wrongIf', at), link: readLink(item['link'], `${at}.link`),
    })),
    shares: list(all['shares'], 'shares', (item, at) => ({
      symbol: text(item['symbol'], `${at}.symbol`, 20), changes: readChanges(item['changes'], `${at}.changes`), note: item['note'] == null ? null : readNote(record(item['note'], `${at}.note`), `${at}.note`),
    })),
    signs: list(all['signs'] ?? [], 'signs', (item, at) => ({
      ...titled(item, at), reading: oneOf(item['reading'], `${at}.reading`, ['helping', 'neutral', 'hurting']), against: paragraph(item, 'against', at), link: readLink(item['link'], `${at}.link`),
    })),
    ideas: list(all['ideas'] ?? [], 'ideas', (item, at) => ({
      title: text(item['title'], `${at}.title`), evidence: paragraph(item, 'evidence', at), against: paragraph(item, 'against', at), priced: paragraph(item, 'priced', at), watchFor: paragraph(item, 'watchFor', at),
      yardstick: text(item['yardstick'], `${at}.yardstick`, 20), link: readLink(item['link'], `${at}.link`),
    })),
    checks: list(all['checks'] ?? [], 'checks', (item, at) => ({ ...titled(item, at), since: readDate(item['since'], `${at}.since`), yardstick: item['yardstick'] == null ? null : text(item['yardstick'], `${at}.yardstick`, 20), result: oneOf(item['result'], `${at}.result`, ['right', 'wrong', 'unclear']) })),
  };
  if (new Set(trends.shares.map(({ symbol }) => symbol)).size !== trends.shares.length) throw new Error('a stock is listed twice');
  return trends;
}

const paragraph = (item: Record<string, unknown>, name: string, at: string) => text(item[name], `${at}.${name}`, PARAGRAPH);

const titled = (item: Record<string, unknown>, at: string) => ({ title: text(item['title'], `${at}.title`), more: paragraph(item, 'more', at) });

const readNote = (item: Record<string, unknown>, at: string): TrendNote => ({ reason: text(item['reason'], `${at}.reason`), more: paragraph(item, 'more', at), link: readLink(item['link'], `${at}.link`) });

function readChanges(value: unknown, at: string): TrendChanges {
  const changes = record(value, at);
  const read = (name: keyof TrendChanges) => (changes[name] === null ? null : number(changes[name], `${at}.${name}`));
  return { month: read('month'), quarter: read('quarter'), half: read('half'), year: read('year') };
}

function readDate(value: unknown, at: string): IsoDate {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value) || Number.isNaN(Date.parse(value))) throw new Error(`${at} must be a date such as 2027-01-02`);
  return value;
}

function oneOf<T extends string>(value: unknown, at: string, choices: readonly T[]): T {
  const found = choices.find((choice) => choice === value);
  if (found === undefined) throw new Error(`${at} must be ${choices.join(', ').replace(/, ([^,]*)$/, ' or $1')}`);
  return found;
}
