import { timeAfter } from './changeLog';
import type { Timestamp } from './types';

/**
 * The parts of merging that are the same for every kind of record. Each device that merges the
 * same copies, in any order, must get the same answer, so every choice here has a fixed tie-break.
 */

/** One record as one device last left it. Null contents mean it was deleted. */
export interface Version<T> {
  changedAt: Timestamp;
  current: T | null;
  /** The times of the versions this one replaced. */
  earlier: Timestamp[];
}
export type Versions<T> = Map<string, Version<T>>;

export interface VersionClash<T> {
  id: string;
  keptAt: Timestamp;
  otherAt: Timestamp;
  other: T | null;
}

export function mergeVersions<T>(
  mine: Versions<T>, theirs: Versions<T>, isSame: (a: T, b: T) => boolean, onClash: (clash: VersionClash<T>) => void,
): Versions<T> {
  const merged = new Map(mine);
  for (const [id, b] of theirs) {
    const a = merged.get(id);
    if (!a) {
      merged.set(id, b);
      continue;
    }
    const [winner, loser] = isBefore(a, b) ? [b, a] : [a, b];
    const earlier = joinTimes(a.earlier, b.earlier, [loser.changedAt]).filter((time) => time !== winner.changedAt);
    const isSettled = hasSeen(a, b) || (a.current && b.current ? isSame(a.current, b.current) : a.current === b.current);
    if (!isSettled) onClash({ id, keptAt: winner.changedAt, otherAt: loser.changedAt, other: loser.current });
    merged.set(id, { ...winner, earlier });
  }
  return merged;
}

/** True if `b` should win. */
function isBefore<T>(a: Version<T>, b: Version<T>): boolean {
  if (a.earlier.includes(b.changedAt)) return false;
  if (b.earlier.includes(a.changedAt)) return true;
  if (a.changedAt !== b.changedAt) return a.changedAt < b.changedAt;
  if (!a.current || !b.current) return a.current !== null;
  return plainText(a.current) < plainText(b.current);
}

/** Whether either was made knowing about the other. */
function hasSeen(a: Pick<Version<unknown>, 'changedAt' | 'earlier'>, b: Pick<Version<unknown>, 'changedAt' | 'earlier'>): boolean {
  return a.earlier.includes(b.changedAt) || b.earlier.includes(a.changedAt);
}

export function replaceVersion<T>(version: Version<T>, current: T | null, at: Timestamp): Version<T> {
  return { changedAt: timeAfter(version.changedAt, at), current, earlier: joinTimes(version.earlier, [version.changedAt]) };
}

/** One value for the whole portfolio, such as the watchlist. */
export interface Single<T> {
  value: T;
  /** Null if it was never set. */
  changedAt: Timestamp | null;
  earlier: Timestamp[];
}

/** `join` makes one value of two that were changed without seeing each other. */
export function mergeSingle<T>(a: Single<T>, b: Single<T>, join: (later: T, before: T) => T): Single<T> {
  if (a.changedAt === null) return b;
  if (b.changedAt === null) return a;
  const [aText, bText] = [plainText(a.value), plainText(b.value)];
  const isBLater = a.changedAt !== b.changedAt ? b.changedAt > a.changedAt : bText > aText;
  const [later, before] = isBLater ? [b, a] : [a, b];
  const earlier = joinTimes(a.earlier, b.earlier, [a.changedAt, b.changedAt]);
  const isSettled = aText === bText || a.earlier.includes(b.changedAt) || b.earlier.includes(a.changedAt);
  if (isSettled) return { ...later, earlier: earlier.filter((time) => time !== later.changedAt) };
  return { value: join(later.value, before.value), changedAt: Math.max(a.changedAt, b.changedAt) + 1, earlier };
}

/** Small things that need no question: the later change to each simply wins, a removal included. */
export interface Noted<T> {
  items: Record<string, T>;
  /** Times of changes that the item itself can't show. */
  times: Record<string, Timestamp>;
}
/** When an item says it was made. Zero if it can't say. */
type MadeAt<T> = (item: T) => Timestamp;

export function mergeNoted<T>(mine: Noted<T>, theirs: Noted<T>, madeAt: MadeAt<T>): Noted<T> {
  const items: Record<string, T> = {};
  const times: Record<string, Timestamp> = {};
  for (const id of new Set([mine, theirs].flatMap((side) => [...Object.keys(side.items), ...Object.keys(side.times)]))) {
    const [a, b] = [timeOf(mine, id, madeAt), timeOf(theirs, id, madeAt)];
    const winner = b === null || (a !== null && (a > b || (a === b && textOf(mine.items[id]) >= textOf(theirs.items[id])))) ? mine : theirs;
    const [item, time] = [winner.items[id], winner.times[id]];
    if (item !== undefined) items[id] = item;
    if (time !== undefined) times[id] = time;
  }
  return { items, times };
}

/** Notes what changed between two sets of items, unless the new item's own time says enough. */
export function noteChanges<T>(before: Noted<T>, after: Record<string, T>, madeAt: MadeAt<T>, at: Timestamp): Record<string, Timestamp> {
  const times = { ...before.times };
  for (const id of new Set([...Object.keys(before.items), ...Object.keys(after)])) {
    const item = after[id];
    if (item === before.items[id]) continue;
    const previous = timeOf(before, id, madeAt);
    if (item !== undefined && madeAt(item) > (previous ?? 0)) Reflect.deleteProperty(times, id);
    else times[id] = timeAfter(previous, at);
  }
  return times;
}

function timeOf<T>({ items, times }: Noted<T>, id: string, madeAt: MadeAt<T>): Timestamp | null {
  const item = items[id];
  return times[id] ?? (item === undefined ? null : madeAt(item));
}

function textOf(item: unknown): string {
  return item === undefined ? '' : plainText(item);
}

export function joinTimes(...lists: Timestamp[][]): Timestamp[] {
  return [...new Set(lists.flat())].sort((a, b) => a - b);
}

/** The same text for the same contents, whatever order the fields were added in. */
export function plainText(value: unknown): string {
  return JSON.stringify(value, (_name, item: unknown) =>
    typeof item === 'object' && item !== null && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)))
      : item,
  );
}
