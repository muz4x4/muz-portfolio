import { logChanges } from './changeLog';
import { copyCashEntry } from './cashRecord';
import { byId, byTime, inIdOrder, isOpen, putTogether, takeApart } from './mergeParts';
import { isSameMovement, isSameSplit, joinNearSplits, joinSameMovements, joinSameTrades } from './mergeTwins';
import { latestCash, setCash } from './portfolio';
import type { Clash, SyncRecord, UserData } from './syncRecord';
import type { CashEntry, Instrument, Portfolio, Timestamp, TradeVersion, Valuation } from './types';
import { joinTimes, mergeNoted, mergeSingle, mergeVersions, noteChanges, plainText, replaceVersion, type Noted, type Versions } from './versions';

const enteredAt = (item: { enteredAt: Timestamp }) => item.enteredAt;

const keepAll = (later: string[], before: string[]) => [...later, ...before.filter((id) => !later.includes(id))];
const isSameValuation = (one: Valuation, two: Valuation) => one.value === two.value && one.date === two.date && one.comment === two.comment;

/** A broker's name for a stock holds no time, so every change to one is noted. */
const never = () => 0;

/** Returns `mine` itself when `theirs` adds nothing. */
export function mergeCopies(mine: UserData, theirs: UserData): UserData {
  const clashes: Clash[] = [...mine.sync.clashes, ...theirs.sync.clashes];
  const [a, b] = [takeApart(mine), takeApart(theirs)];

  const trades = mergeVersions(a.trades, b.trades, (one, two) => plainText(one.trade) === plainText(two.trade), ({ id, ...clash }) => {
    clashes.push({ kind: 'trade', recordId: id, ...clash });
  });
  joinSameTrades(trades, clashes);
  const movements = mergeVersions(a.movements, b.movements, isSameMovement, ({ id, ...clash }) => {
    clashes.push({ kind: 'movement', recordId: id, ...clash });
  });
  joinSameMovements(movements);
  const splits = mergeVersions(a.splits, b.splits, isSameSplit, ({ id, ...clash }) => {
    clashes.push({ kind: 'split', recordId: id, ...clash });
  });
  joinNearSplits(splits, clashes);
  const assets = mergeVersions(a.assets, b.assets, (one, two) => one.name === two.name, ({ id, ...clash }) => {
    clashes.push({ kind: 'asset', recordId: id, ...clash });
  });
  const valuations = mergeVersions(a.valuations, b.valuations, isSameValuation, ({ id, ...clash }) => {
    clashes.push({ kind: 'valuation', recordId: id, ...clash });
  });
  const cashClash = findCashClash(mine, theirs);
  if (cashClash) clashes.push(cashClash);

  const merged = putTogether({
    trades,
    movements,
    splits,
    assets,
    valuations,
    assetOrder: mergeSingle(a.assetOrder, b.assetOrder, keepAll),
    cash: mergeNoted(a.cash, b.cash, enteredAt),
    prices: mergeNoted(a.prices, b.prices, enteredAt),
    names: mergeNoted(a.names, b.names, never),
    // Nothing that either device added is dropped.
    watchlist: mergeSingle(a.watchlist, b.watchlist, keepAll),
    // Both devices' files are now here, so they reach as far as the further one.
    cashFile: mergeSingle(a.cashFile, b.cashFile, (later, before) => ((later ?? '') > (before ?? '') ? later : before)),
    instruments: mergeInstruments(mine.portfolio, theirs.portfolio),
    removed: mergeRemoved(a.removed, b.removed),
  }, clashes);
  if (!isSamePortfolio(mine.portfolio, merged.portfolio)) return merged;
  return plainText(mine.sync) === plainText(merged.sync) ? mine : { portfolio: mine.portfolio, sync: merged.sync };
}

/** Records an edit made on this device, and lets back in any set-aside sale that now fits. */
export function recordEdit(before: UserData, after: Portfolio, at: Timestamp): UserData {
  const portfolio = logChanges(before.portfolio, after, at);
  const { changes: old } = before.portfolio;
  const now = portfolio.changes;
  const { earlier } = before.sync;
  const was = takeApart(before);
  const isCashFileChanged = portfolio.cashFileOn !== before.portfolio.cashFileOn;
  const sync: SyncRecord = {
    ...before.sync,
    earlier: {
      trades: addEarlier(earlier.trades, { ...old.trades, ...old.deletedTrades }, { ...now.trades, ...now.deletedTrades }),
      movements: addEarlier(earlier.movements, { ...old.movements, ...old.deletedMovements }, { ...now.movements, ...now.deletedMovements }),
      splits: addEarlier(earlier.splits, { ...old.splits, ...old.deletedSplits }, { ...now.splits, ...now.deletedSplits }),
      assets: addEarlier(earlier.assets, { ...old.assets, ...old.deletedAssets }, { ...now.assets, ...now.deletedAssets }),
      valuations: addEarlier(earlier.valuations, { ...old.valuations, ...old.deletedValuations }, { ...now.valuations, ...now.deletedValuations }),
      assetOrder: old.assetOrder !== null && now.assetOrder !== old.assetOrder ? joinTimes(earlier.assetOrder, [old.assetOrder]) : earlier.assetOrder,
      watchlist: old.watchlist !== null && now.watchlist !== old.watchlist ? joinTimes(earlier.watchlist, [old.watchlist]) : earlier.watchlist,
      cashFile: isCashFileChanged && was.cashFile.changedAt !== null ? joinTimes(earlier.cashFile, [was.cashFile.changedAt]) : earlier.cashFile,
    },
    noted: {
      cash: noteChanges(was.cash, byId(portfolio.cashEntries), enteredAt, at),
      // A price or name that went with its stock comes back with it, so that is no change of its own.
      prices: noteChanges(keepKnown(was.prices, (id) => id, portfolio), portfolio.typedPrices, enteredAt, at),
      names: noteChanges(keepKnown(was.names, (_name, id) => id, portfolio), portfolio.brokerNames, never, at),
      cashFile: isCashFileChanged ? Math.max(at, (was.cashFile.changedAt ?? 0) + 1) : before.sync.noted.cashFile,
    },
  };
  const data = { portfolio, sync };
  return countQuestions(sync) > 0 ? putTogether(takeApart(data), sync.clashes) : data;
}

/** `kept` is the version already in use. Either answer is a new change, so every device learns the question is closed. */
export function answerClash(data: UserData, clash: Clash, answer: 'kept' | 'other', at: Timestamp, newEntryId: string): UserData {
  const parts = takeApart(data);
  if (!isOpen(clash, data.portfolio, parts)) return data;
  if (clash.kind === 'cash') {
    const id = answer === 'kept' ? clash.keptId : clash.otherId;
    const chosen = data.portfolio.cashEntries.find((entry) => entry.id === id);
    if (!chosen) return data;
    return recordEdit(data, setCash(data.portfolio, copyCashEntry(chosen, newEntryId, at)), at);
  }
  const choose = <T>(versions: Versions<T>, other: T | null) => {
    const kept = versions.get(clash.recordId);
    if (kept) versions.set(clash.recordId, replaceVersion(kept, answer === 'kept' ? kept.current : other, at));
  };
  if (clash.kind === 'trade') choose(parts.trades, clash.other);
  else if (clash.kind === 'split') choose(parts.splits, clash.other);
  else if (clash.kind === 'asset') choose(parts.assets, clash.other);
  else if (clash.kind === 'valuation') choose(parts.valuations, clash.other);
  else choose(parts.movements, clash.other);
  return putTogether(parts, data.sync.clashes);
}

export function dropSetAside(data: UserData, tradeId: string, at: Timestamp): UserData {
  const parts = takeApart(data);
  const version = parts.trades.get(tradeId);
  if (!version || !data.sync.setAside.some(({ trade }) => trade.id === tradeId)) return data;
  parts.trades.set(tradeId, replaceVersion(version, null, at));
  return putTogether(parts, data.sync.clashes);
}

/**
 * Goes back to a backup on every device. The backup is applied as new changes, because
 * simply loading it would let the newer copies on other devices undo it.
 */
export function restoreEverywhere(data: UserData, backup: Portfolio, at: Timestamp): UserData {
  let settled = data;
  // Whatever was in question no longer matters, on any device.
  for (const clash of data.sync.clashes) settled = answerClash(settled, clash, 'kept', at, `restored-${at}`);
  for (const { trade } of settled.sync.setAside) settled = dropSetAside(settled, trade.id, at);

  const { portfolio } = settled;
  const target: Portfolio = {
    ...backup,
    trades: keepSame(backup.trades, portfolio.trades),
    movements: keepSame(backup.movements, portfolio.movements),
    splits: keepSame(backup.splits, portfolio.splits),
    assets: keepSame(backup.assets, portfolio.assets),
    valuations: keepSame(backup.valuations, portfolio.valuations),
    assetOrder: plainText(backup.assetOrder) === plainText(portfolio.assetOrder) ? portfolio.assetOrder : backup.assetOrder,
    cashEntries: keepSame(backup.cashEntries, portfolio.cashEntries),
    typedPrices: Object.fromEntries(Object.entries(backup.typedPrices).map(([id, typed]) => {
      const current = portfolio.typedPrices[id];
      return [id, current && plainText(current) === plainText(typed) ? current : typed];
    })),
    watchlist: plainText(backup.watchlist) === plainText(portfolio.watchlist) ? portfolio.watchlist : backup.watchlist,
  };
  const restored = recordEdit(settled, target, at);
  // Another device may hold the very versions the backup did. They were seen here, and replaced.
  const { changes } = restored.portfolio;
  const { earlier } = restored.sync;
  return {
    ...restored,
    sync: {
      ...restored.sync,
      earlier: {
        ...earlier,
        trades: addEarlier(earlier.trades, backup.changes.trades, changes.trades),
        movements: addEarlier(earlier.movements, backup.changes.movements, changes.movements),
        splits: addEarlier(earlier.splits, backup.changes.splits, changes.splits),
        assets: addEarlier(earlier.assets, backup.changes.assets, changes.assets),
        valuations: addEarlier(earlier.valuations, backup.changes.valuations, changes.valuations),
      },
    },
  };
}

/** How many things only the user can settle. */
export function countQuestions({ clashes, setAside }: SyncRecord): number {
  return clashes.length + setAside.length;
}

export function isSamePortfolio(a: Portfolio, b: Portfolio): boolean {
  return a === b || plainText(inFixedOrder(a)) === plainText(inFixedOrder(b));
}

/** A balance is a clash only if each device set one that the other had not seen. */
function findCashClash(mine: UserData, theirs: UserData): Clash | null {
  const [a, b] = [latestCash(mine.portfolio), latestCash(theirs.portfolio)];
  const hasSeen = ({ portfolio, sync }: UserData, { id }: CashEntry) => id in sync.noted.cash || portfolio.cashEntries.some((entry) => entry.id === id);
  if (!a || !b || a.balance === b.balance || hasSeen(theirs, a) || hasSeen(mine, b)) return null;
  const [other, kept] = byTime([a, b]);
  return other && kept ? { kind: 'cash', keptId: kept.id, otherId: other.id } : null;
}

/** An instrument's details are saved with each of its trades, so the side with the newest trade has the latest. */
function mergeInstruments(mine: Portfolio, theirs: Portfolio): Record<string, Instrument> {
  const newestTrade = (portfolio: Portfolio, instrumentId: string) =>
    portfolio.trades.reduce((newest, trade) => (trade.instrumentId === instrumentId ? Math.max(newest, portfolio.changes.trades[trade.id] ?? 0) : newest), 0);
  const merged = { ...mine.instruments };
  for (const [id, instrument] of Object.entries(theirs.instruments)) {
    const known = merged[id];
    const lead = newestTrade(theirs, id) - newestTrade(mine, id);
    if (!known || lead > 0 || (lead === 0 && plainText(instrument) > plainText(known))) merged[id] = instrument;
  }
  return merged;
}

/** Both devices' removed trades. Two copies of one are the broker's same record, so any fixed choice will do. */
function mergeRemoved(mine: Record<string, TradeVersion>, theirs: Record<string, TradeVersion>): Record<string, TradeVersion> {
  const merged = { ...mine };
  for (const [id, version] of Object.entries(theirs)) {
    const known = merged[id];
    if (!known || plainText(version) > plainText(known)) merged[id] = version;
  }
  return merged;
}

type Times = Record<string, Timestamp>;

/** Remembers the time of each version that has just been replaced. */
function addEarlier(earlier: Record<string, Timestamp[]>, before: Times, now: Times): Record<string, Timestamp[]> {
  const added = { ...earlier };
  for (const [id, time] of Object.entries(before)) {
    if (now[id] !== undefined && now[id] !== time) added[id] = joinTimes(added[id] ?? [], [time]);
  }
  return added;
}

/** Leaves out whatever belongs to a stock that is no longer here. */
function keepKnown<T>({ items, times }: Noted<T>, instrumentIdOf: (key: string, item: T) => string, { instruments }: Portfolio): Noted<T> {
  return { items: Object.fromEntries(Object.entries(items).filter(([key, item]) => Object.hasOwn(instruments, instrumentIdOf(key, item)))), times };
}

/** Uses the record already here wherever it is the same, so it doesn't count as a change. */
function keepSame<T extends { id: string }>(wanted: readonly T[], current: readonly T[]): T[] {
  const known = byId(current);
  return wanted.map((record) => {
    const same = known[record.id];
    return same && plainText(same) === plainText(record) ? same : record;
  });
}

function inFixedOrder(portfolio: Portfolio): Portfolio {
  return {
    ...portfolio, trades: inIdOrder(portfolio.trades), movements: inIdOrder(portfolio.movements), splits: inIdOrder(portfolio.splits),
    assets: inIdOrder(portfolio.assets), valuations: inIdOrder(portfolio.valuations), cashEntries: inIdOrder(portfolio.cashEntries),
  };
}
