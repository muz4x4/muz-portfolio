/** The sums and dates behind Trends, as plain functions, so an assistant doesn't do them itself. */
import type { TrendChanges, TrendCheck, TrendsKind } from '../src/domain/trends.ts';
import { round } from './insightsFigures.ts';

/** One day's closing price. */
export interface Close { date: string; price: number }

export interface TrendFigures {
  kind: TrendsKind;
  markets: { name: string; changes: TrendChanges }[];
  shares: { symbol: string; changes: TrendChanges }[];
  /** The shares that need a reason this time. */
  lookUp: string[];
  checks: Pick<TrendCheck, 'since' | 'yardstick' | 'result'>[];
}

const MONTHS = { month: 1, quarter: 3, half: 6, year: 12 } as const;
const NEW_YORK = 'America/New_York';
const HOUR = 3_600_000;
const WEEK = 7 * 24 * HOUR;

export function changesOf(closes: readonly Close[]): TrendChanges {
  const last = closes.at(-1);
  if (!last) throw new Error('no prices');
  const over = (months: number) => changeSince(closes, monthsBefore(last.date, months));
  return { month: over(MONTHS.month), quarter: over(MONTHS.quarter), half: over(MONTHS.half), year: over(MONTHS.year) };
}

/** In percent, from the close on that day or the last one before it. Null if the prices don't go back that far. */
export function changeSince(closes: readonly Close[], date: string): number | null {
  const [from, to] = [closes.findLast((close) => close.date <= date), closes.at(-1)];
  return from && to ? round((to.price / from.price - 1) * 100, 1) : null;
}

/** How far the price is from its 200-day average, in percent. */
export function fromAverage(closes: readonly Close[]): number | null {
  const days = closes.slice(-200);
  const [last, average] = [days.at(-1), days.reduce((total, { price }) => total + price, 0) / days.length];
  return days.length === 200 && last ? round((last.price / average - 1) * 100, 1) : null;
}

function monthsBefore(date: string, months: number): string {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  const lastDay = new Date(Date.UTC(year, month - months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 - months, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

/** Looking up every share each week would cost too much, so a week's look takes only those that moved a lot. */
const BIG_WEEK = 8;
const MOST = { week: 5, month: 20 } as const;

export function sharesToLookUp(kind: TrendsKind, shares: readonly { symbol: string; week: number }[]): string[] {
  return shares
    .filter(({ week }) => kind === 'month' || Math.abs(week) >= BIG_WEEK)
    .sort((a, b) => Math.abs(b.week) - Math.abs(a.week))
    .slice(0, MOST[kind])
    .map(({ symbol }) => symbol);
}

/** Closer than this to the market, an idea has shown nothing either way. */
const CLEAR_LEAD = 5;
const CLEAR_MOVE = 2;

/** Marked by price alone, so that whoever had the idea doesn't mark it. */
export function markIdea(change: number, market: number): TrendCheck['result'] {
  const lead = change - market;
  return lead >= CLEAR_LEAD ? 'right' : lead <= -CLEAR_LEAD ? 'wrong' : 'unclear';
}

export function markSigns(reading: string, market: number): TrendCheck['result'] {
  if (Math.abs(market) < CLEAR_MOVE || (reading !== 'helping' && reading !== 'hurting')) return 'unclear';
  return (reading === 'helping') === market > 0 ? 'right' : 'wrong';
}

/**
 * Which look is due, or null. One is due each weekend, once the US market has closed for the week, and the
 * first in a calendar month is the longer one, unless one was written in the last week of the month before,
 * because little changes in days. It goes by the clock, so a public holiday doesn't stop it.
 */
export function trendsDue(keys: readonly string[], zone: string, now: number): TrendsKind | null {
  const inNewYork = new Date(now).toLocaleString('sv-SE', { timeZone: NEW_YORK });
  const asIfUtc = Date.parse(`${inNewYork.replace(' ', 'T')}Z`);
  const [weekday, hour] = [new Date(asIfUtc).getUTCDay(), (asIfUtc % (24 * HOUR)) / HOUR];
  const isWeekend = (weekday === 5 && hour >= 16) || weekday === 6 || weekday === 0 || (weekday === 1 && hour < 9);
  if (!isWeekend) return null;
  const sinceClose = (((weekday + 2) % 7) * 24 + hour - 16) * HOUR;
  const written = keys.flatMap((key) => {
    const [, kind, time = ''] = /^trends-(week|month):(.+)$/.exec(key) ?? [];
    return kind && !Number.isNaN(Date.parse(time)) ? [{ kind, time: Date.parse(time) }] : [];
  });
  if (written.some(({ time }) => time > now - sinceClose)) return null;
  const monthOf = (time: number) => new Date(time).toLocaleDateString('sv-SE', { timeZone: zone }).slice(0, 7);
  return written.some(({ kind, time }) => kind === 'month' && [time, time + WEEK].some((day) => monthOf(day) === monthOf(now))) ? 'week' : 'month';
}

/** Puts the figures beside the words an assistant wrote, in the layout that `domain/trends.ts` reads. */
export function joinTrends(words: unknown, { kind, markets, shares, lookUp, checks }: TrendFigures, written: Date): Record<string, unknown> {
  const { summary, topics, notes, dates, calendarChecked, signs, ideas, checks: told } = words as Record<string, unknown>;
  const noteOf = new Map(listOf(notes, 'notes').map(({ symbol, ...note }) => [symbol, note]));
  for (const symbol of noteOf.keys()) if (!shares.some((share) => share.symbol === symbol)) throw new Error(`${String(symbol)} isn’t in the figures`);
  const missing = lookUp.filter((symbol) => !noteOf.has(symbol));
  if (missing.length > 0) throw new Error(`notes has nothing on ${missing.join(', ')}`);
  // A link is the only proof that hours change, and a wrong one could cost the user a night.
  const today = written.toLocaleDateString('sv-SE', { timeZone: NEW_YORK });
  for (const { title, date, kind: about, link } of listOf(dates, 'dates')) {
    if (typeof date === 'string' && date < today) throw new Error(`dates: ${String(title)} is in the past`);
    if (about === 'hours' && !link) throw new Error(`dates: ${String(title)} needs a link to a page that says so`);
  }
  const base = { kind, written: `${written.toISOString().slice(0, 19)}Z`, summary, markets, topics, dates, calendarChecked: calendarChecked === true, shares: shares.map((share) => ({ ...share, note: noteOf.get(share.symbol) ?? null })) };
  if (kind === 'week') return base;
  const isAbout = (check: Record<string, unknown>, { yardstick, since }: { yardstick: string | null; since: string }) => (check['yardstick'] ?? null) === yardstick && check['since'] === since;
  const checked = checks.map((marked) => {
    const check = listOf(told ?? [], 'checks').find((each) => isAbout(each, marked));
    if (!check) throw new Error(`checks has nothing on ${marked.yardstick ?? 'the signs'} from ${marked.since}`);
    return { ...check, ...marked };
  });
  return { ...base, signs, ideas, checks: checked };
}

function listOf(value: unknown, name: string): Record<string, unknown>[] {
  if (!Array.isArray(value)) throw new Error(`${name} must be a list`);
  return value as Record<string, unknown>[];
}
