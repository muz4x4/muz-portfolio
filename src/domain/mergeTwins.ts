import { isDealCode, isSameDeal, isStatementNumberOf } from './dealCode';
import { tidyReference } from './position';
import type { Clash } from './syncRecord';
import { isNearSplit, splitRatio } from './splits';
import type { Movement, StockSplit, Trade, TradeVersion } from './types';
import { plainText, replaceVersion, type Version, type Versions } from './versions';

/** One record that reached both devices, under two ids. */

/**
 * One trade that reached both devices has two ids. The broker's reference shows it, whole or as a
 * statement's short code. The broker's own record outranks a typed one, and otherwise the later stays.
 */
export function joinSameTrades(versions: Versions<TradeVersion>, clashes: Clash[]): void {
  joinTwins(versions, (a, b) => isSameTrade(a.trade, b.trade), ({ trade }) => authority(trade), (keptId, kept, extra) => {
    const [a, b] = [kept.current?.trade, extra.current?.trade];
    if (!a || !b || !extra.current || authority(a) !== authority(b)) return;
    const same = { id: keptId, enteredAt: 0, reference: null };
    if (plainText({ ...a, ...same }) === plainText({ ...b, ...same })) return;
    const other = { instrument: extra.current.instrument, trade: { ...b, id: keptId } };
    clashes.push({ kind: 'trade', recordId: keptId, keptAt: kept.changedAt, otherAt: extra.changedAt, other });
  });
}

function isSameTrade(a: Trade, b: Trade): boolean {
  const isSameStock = a.instrumentId === b.instrumentId;
  const reference = tidyReference(a.reference);
  return (isSameStock && reference !== '' && reference === tidyReference(b.reference)) || isSameDeal(a, b, isSameStock);
}

/** The broker's history, then its statements, then what was typed. */
function authority({ source, reference }: Trade): number {
  if (source === 'typed') return 0;
  return isDealCode(reference) ? 1 : 2;
}

export function isSameMovement(a: Movement, b: Movement): boolean {
  // A statement's number and the Transactions file's reference are two names for one payment.
  const isSameReference = a.reference === b.reference || isStatementNumberOf(a.reference, b.reference) || isStatementNumberOf(b.reference, a.reference);
  return isSameReference && plainText({ ...a, reference: null }) === plainText({ ...b, reference: null });
}

export function joinSameMovements(versions: Versions<Movement>): void {
  joinTwins(versions, (a, b) => a.reference !== null && isSameMovement({ ...a, ...ANY_WORDING }, { ...b, ...ANY_WORDING })
    // A file can hold two alike, and gives each its own id. An id made in the app has no colon.
    && !(a.id.includes(':') && b.id.includes(':')), () => 0);
}

export function isSameSplit(a: StockSplit, b: StockSplit): boolean {
  return a.date === b.date && splitRatio(a) === splitRatio(b);
}

/** One split entered on two devices, a few days apart. Counting both would be badly wrong, so the later stays. */
export function joinNearSplits(versions: Versions<StockSplit>, clashes: Clash[]): void {
  joinTwins(versions, isNearSplit, () => 0, (keptId, kept, extra) => {
    if (!kept.current || !extra.current || splitRatio(kept.current) === splitRatio(extra.current)) return;
    clashes.push({ kind: 'split', recordId: keptId, keptAt: kept.changedAt, otherAt: extra.changedAt, other: { ...extra.current, id: keptId } });
  });
}

/** What can differ between two copies of one payment. */
const ANY_WORDING = { id: '', kind: 'other', date: '', note: null, source: 'file', enteredAt: 0 } as const;

/** Keeps one of each pair and deletes the other. */
function joinTwins<T>(
  versions: Versions<T>, isTwin: (a: T, b: T) => boolean, rank: (item: T) => number,
  onJoin: (keptId: string, kept: Version<T>, extra: Version<T>) => void = () => undefined,
): void {
  const kept: string[] = [];
  for (const id of [...versions.keys()].sort()) {
    const version = versions.get(id);
    if (!version?.current) continue;
    const { current } = version;
    const place = kept.findIndex((other) => {
      const twin = versions.get(other)?.current;
      return twin !== null && twin !== undefined && isTwin(twin, current);
    });
    const twinId = kept[place];
    const twin = twinId === undefined ? undefined : versions.get(twinId);
    if (twinId === undefined || !twin?.current) {
      kept.push(id);
      continue;
    }
    const lead = rank(twin.current) - rank(current) || twin.changedAt - version.changedAt;
    const [keptId, keeper, extraId, extra] = lead > 0 ? [twinId, twin, id, version] : [id, version, twinId, twin];
    kept[place] = keptId;
    onJoin(keptId, keeper, extra);
    // Only one tick later, so every device that joins them makes the very same deletion.
    versions.set(extraId, replaceVersion(extra, null, extra.changedAt));
  }
}
