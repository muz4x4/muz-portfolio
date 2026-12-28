import type { ChangeLog, Portfolio, Timestamp } from './types';

/**
 * Notes when each part of the user's data last changed, so copies on two devices can be
 * merged. Cash and typed prices need no note, because each already holds its own time.
 */
export function logChanges(before: Portfolio, after: Portfolio, at: Timestamp): Portfolio {
  const { changes } = before;
  const trades = logRecords(before.trades, after.trades, changes.trades, changes.deletedTrades, at);
  const movements = logRecords(before.movements, after.movements, changes.movements, changes.deletedMovements, at);
  return {
    ...after,
    changes: {
      trades: trades.changed,
      deletedTrades: trades.deleted,
      movements: movements.changed,
      deletedMovements: movements.deleted,
      watchlist: after.watchlist === before.watchlist ? changes.watchlist : at,
    },
  };
}

type Times = Record<string, Timestamp>;

function logRecords(
  before: readonly { id: string }[], after: readonly { id: string }[], wasChanged: Times, wasDeleted: Times, at: Timestamp,
): { changed: Times; deleted: Times } {
  const changed: Times = {};
  const known = new Map(before.map((record) => [record.id, record]));
  for (const record of after) {
    // An untouched record is still the very same object.
    changed[record.id] = known.get(record.id) === record ? (wasChanged[record.id] ?? at) : at;
  }
  // Undoing a deletion brings a record back, so it is no longer deleted.
  const deleted = Object.fromEntries(Object.entries(wasDeleted).filter(([id]) => !Object.hasOwn(changed, id)));
  for (const id of known.keys()) {
    if (!Object.hasOwn(changed, id)) deleted[id] = at;
  }
  return { changed, deleted };
}

/** When anything in the user's data last changed. Null if nothing ever has. */
export function lastChange({ changes, cashEntries, typedPrices }: Portfolio): Timestamp | null {
  const { watchlist, ...records }: ChangeLog = changes;
  const times = Object.values(records).flatMap((log) => Object.values(log));
  const entered = [...cashEntries, ...Object.values(typedPrices)].map((entry) => entry.enteredAt);
  // Not Math.max(...times): a long history has more records than a call may have arguments.
  return [...times, ...entered].reduce((latest, time) => Math.max(latest, time), watchlist ?? 0) || null;
}
