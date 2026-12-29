import type { ChangeLog, Portfolio, Timestamp } from './types';

/**
 * Notes when each part of the user's data last changed, so copies on two devices can be
 * merged. Cash and typed prices hold their own times, and anything else about them is noted
 * in the sync record.
 *
 * A change is always timed later than the version it replaces, even if the other device
 * that made that version has a fast clock.
 */
export function logChanges(before: Portfolio, after: Portfolio, at: Timestamp): Portfolio {
  const { changes } = before;
  const trades = logRecords(before.trades, after.trades, changes.trades, changes.deletedTrades, at);
  const movements = logRecords(before.movements, after.movements, changes.movements, changes.deletedMovements, at);
  const splits = logRecords(before.splits, after.splits, changes.splits, changes.deletedSplits, at);
  const assets = logRecords(before.assets, after.assets, changes.assets, changes.deletedAssets, at);
  const valuations = logRecords(before.valuations, after.valuations, changes.valuations, changes.deletedValuations, at);
  return {
    ...after,
    changes: {
      trades: trades.changed,
      deletedTrades: trades.deleted,
      movements: movements.changed,
      deletedMovements: movements.deleted,
      splits: splits.changed,
      deletedSplits: splits.deleted,
      assets: assets.changed,
      deletedAssets: assets.deleted,
      valuations: valuations.changed,
      deletedValuations: valuations.deleted,
      assetOrder: after.assetOrder === before.assetOrder ? changes.assetOrder : timeAfter(changes.assetOrder, at),
      watchlist: after.watchlist === before.watchlist ? changes.watchlist : timeAfter(changes.watchlist, at),
    },
  };
}

type Times = Record<string, Timestamp>;

function logRecords(
  before: readonly { id: string }[], after: readonly { id: string }[], wasChanged: Times, wasDeleted: Times, at: Timestamp,
): { changed: Times; deleted: Times } {
  const changed: Times = {};
  const lastTime = (id: string) => wasChanged[id] ?? wasDeleted[id] ?? null;
  const known = new Map(before.map((record) => [record.id, record]));
  for (const record of after) {
    // An untouched record is still the very same object.
    changed[record.id] = known.get(record.id) === record ? (wasChanged[record.id] ?? at) : timeAfter(lastTime(record.id), at);
  }
  // Undoing a deletion brings a record back, so it is no longer deleted.
  const deleted = Object.fromEntries(Object.entries(wasDeleted).filter(([id]) => !Object.hasOwn(changed, id)));
  for (const id of known.keys()) {
    if (!Object.hasOwn(changed, id)) deleted[id] = timeAfter(lastTime(id), at);
  }
  return { changed, deleted };
}

/** When anything in the user's data last changed. Null if nothing ever has. */
export function lastChange({ changes, cashEntries, typedPrices }: Portfolio): Timestamp | null {
  const { watchlist, assetOrder, ...records }: ChangeLog = changes;
  const times = Object.values(records).flatMap((log) => Object.values(log));
  const entered = [...cashEntries, ...Object.values(typedPrices)].map((entry) => entry.enteredAt);
  // Not Math.max(...times): a long history has more records than a call may have arguments.
  return [...times, ...entered].reduce((latest, time) => Math.max(latest, time), Math.max(watchlist ?? 0, assetOrder ?? 0)) || null;
}

export function timeAfter(previous: Timestamp | null, at: Timestamp): Timestamp {
  return previous === null ? at : Math.max(at, previous + 1);
}
