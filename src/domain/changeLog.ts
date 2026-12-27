import type { ChangeLog, Portfolio, Timestamp } from './types';

/**
 * Notes when each part of the user's data last changed, so copies on two devices can be
 * merged. Cash and typed prices need no note, because each already holds its own time.
 */
export function logChanges(before: Portfolio, after: Portfolio, at: Timestamp): Portfolio {
  const trades: ChangeLog['trades'] = {};
  const known = new Map(before.trades.map((trade) => [trade.id, trade]));
  for (const trade of after.trades) {
    // An untouched trade is still the very same object.
    trades[trade.id] = known.get(trade.id) === trade ? (before.changes.trades[trade.id] ?? at) : at;
  }
  // Undoing a deletion brings a trade back, so it is no longer deleted.
  const deletedTrades = Object.fromEntries(Object.entries(before.changes.deletedTrades).filter(([id]) => !Object.hasOwn(trades, id)));
  for (const id of known.keys()) {
    if (!Object.hasOwn(trades, id)) deletedTrades[id] = at;
  }
  const watchlist = after.watchlist === before.watchlist ? before.changes.watchlist : at;
  return { ...after, changes: { trades, deletedTrades, watchlist } };
}

/** When anything in the user's data last changed. Null if nothing ever has. */
export function lastChange({ changes, cashEntries, typedPrices }: Portfolio): Timestamp | null {
  const entered = [...cashEntries, ...Object.values(typedPrices)].map((entry) => entry.enteredAt);
  const latest = Math.max(changes.watchlist ?? 0, ...Object.values(changes.trades), ...Object.values(changes.deletedTrades), ...entered);
  return latest || null;
}
