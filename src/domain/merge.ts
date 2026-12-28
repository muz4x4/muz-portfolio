import { logChanges } from './changeLog';
import { isDealCode, isSameDeal, isStatementNumberOf } from './dealCode';
import { latestCash, setCash } from './portfolio';
import { checkTrades, tidyReference } from './position';
import type { Clash, SetAsideTrade, SyncRecord, TradeVersion, UserData } from './syncRecord';
import type { CashEntry, Instrument, IsoDate, Movement, Portfolio, Timestamp, Trade, TypedPrice } from './types';
import {
  joinTimes, mergeNoted, mergeSingle, mergeVersions, noteChanges, plainText, replaceVersion, type Noted, type Single, type Version, type Versions,
} from './versions';

/**
 * Merging the copies on two devices, record by record. The rules (CLAUDE.md, section 7):
 * the latest change to a record wins, a deletion is a change, and nothing is lost without
 * the user being asked. Every device that merges the same copies, in any order, must get
 * the same answer, or two devices would undo each other for ever.
 */

/** Everything the devices share, taken apart so that each kind can be merged on its own. */
interface Parts {
  trades: Versions<TradeVersion>;
  movements: Versions<Movement>;
  cash: Noted<CashEntry>;
  prices: Noted<TypedPrice>;
  names: Noted<string>;
  watchlist: Single<string[]>;
  cashFile: Single<IsoDate | null>;
  instruments: Record<string, Instrument>;
}

const enteredAt = (item: { enteredAt: Timestamp }) => item.enteredAt;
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
  const cashClash = findCashClash(mine, theirs);
  if (cashClash) clashes.push(cashClash);

  const merged = putTogether({
    trades,
    movements,
    cash: mergeNoted(a.cash, b.cash, enteredAt),
    prices: mergeNoted(a.prices, b.prices, enteredAt),
    names: mergeNoted(a.names, b.names, never),
    // Nothing that either device added is dropped.
    watchlist: mergeSingle(a.watchlist, b.watchlist, (later, before) => [...later, ...before.filter((id) => !later.includes(id))]),
    // Both devices' files are now here, so they reach as far as the further one.
    cashFile: mergeSingle(a.cashFile, b.cashFile, (later, before) => ((later ?? '') > (before ?? '') ? later : before)),
    instruments: mergeInstruments(mine.portfolio, theirs.portfolio),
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
    return recordEdit(data, setCash(data.portfolio, { ...chosen, id: newEntryId, enteredAt: at }), at);
  }
  const choose = <T>(versions: Versions<T>, other: T | null) => {
    const kept = versions.get(clash.recordId);
    if (kept) versions.set(clash.recordId, replaceVersion(kept, answer === 'kept' ? kept.current : other, at));
  };
  if (clash.kind === 'trade') choose(parts.trades, clash.other);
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

// --- Taking apart and putting back together ---

function takeApart({ portfolio, sync }: UserData): Parts {
  const { changes } = portfolio;
  const trades: Versions<TradeVersion> = new Map();
  const addTrade = (id: string, changedAt: Timestamp, current: TradeVersion | null) => {
    trades.set(id, { changedAt, current, earlier: sync.earlier.trades[id] ?? [] });
  };
  for (const [id, time] of Object.entries(changes.deletedTrades)) addTrade(id, time, null);
  for (const trade of portfolio.trades) {
    const instrument = portfolio.instruments[trade.instrumentId];
    if (instrument) addTrade(trade.id, changes.trades[trade.id] ?? trade.enteredAt, { trade, instrument });
  }
  for (const { trade, instrument, changedAt } of sync.setAside) addTrade(trade.id, changedAt, { trade, instrument });

  const movements: Versions<Movement> = new Map();
  const addMovement = (id: string, changedAt: Timestamp, current: Movement | null) => {
    movements.set(id, { changedAt, current, earlier: sync.earlier.movements[id] ?? [] });
  };
  for (const [id, time] of Object.entries(changes.deletedMovements)) addMovement(id, time, null);
  for (const movement of portfolio.movements) addMovement(movement.id, changes.movements[movement.id] ?? movement.enteredAt, movement);

  return {
    trades,
    movements,
    cash: { items: byId(portfolio.cashEntries), times: sync.noted.cash },
    prices: { items: portfolio.typedPrices, times: sync.noted.prices },
    names: { items: portfolio.brokerNames, times: sync.noted.names },
    watchlist: { value: portfolio.watchlist, changedAt: changes.watchlist, earlier: sync.earlier.watchlist },
    // Before version 0.6.0 nothing noted when a cash file was loaded.
    cashFile: { value: portfolio.cashFileOn, changedAt: sync.noted.cashFile ?? (portfolio.cashFileOn === null ? null : 0), earlier: sync.earlier.cashFile },
    instruments: portfolio.instruments,
  };
}

function putTogether(parts: Parts, clashes: readonly Clash[]): UserData {
  const aside = setAsideOversold(parts.trades);
  const setAside: SetAsideTrade[] = [];
  const trades = list(parts.trades, (version, changedAt) => {
    if (!aside.has(version.trade.id)) return true;
    setAside.push({ ...version, changedAt });
    return false;
  });
  const movements = list(parts.movements);

  const known = { ...parts.instruments };
  for (const { instrument } of trades.current) known[instrument.id] ??= instrument;
  const used = new Set([...trades.current.map(({ trade }) => trade.instrumentId), ...parts.watchlist.value]);
  const keepUsed = <T>(items: Record<string, T>) => Object.fromEntries(Object.entries(items).filter(([id]) => used.has(id)));

  const portfolio: Portfolio = {
    instruments: keepUsed(known),
    trades: trades.current.map(({ trade }) => trade),
    movements: movements.current,
    cashEntries: byTime(Object.values(parts.cash.items)),
    watchlist: parts.watchlist.value,
    typedPrices: keepUsed(parts.prices.items),
    brokerNames: Object.fromEntries(Object.entries(parts.names.items).filter(([, id]) => used.has(id))),
    cashFileOn: parts.cashFile.value,
    changes: {
      trades: trades.changed, deletedTrades: trades.deleted, movements: movements.changed, deletedMovements: movements.deleted, watchlist: parts.watchlist.changedAt,
    },
  };
  const open = new Map(clashes.filter((clash) => isOpen(clash, portfolio, parts)).map((clash) => [clashKey(clash), clash]));
  return {
    portfolio,
    sync: {
      earlier: { trades: trades.earlier, movements: movements.earlier, watchlist: parts.watchlist.earlier, cashFile: parts.cashFile.earlier },
      noted: { cash: parts.cash.times, prices: parts.prices.times, names: parts.names.times, cashFile: parts.cashFile.changedAt },
      setAside,
      clashes: [...open].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, clash]) => clash),
    },
  };
}

/** Sorts versions into what is here, what was deleted and when. `isKept` can leave one out. */
function list<T>(versions: Versions<T>, isKept: (current: T, changedAt: Timestamp) => boolean = () => true) {
  const current: T[] = [];
  const changed: Record<string, Timestamp> = {};
  const deleted: Record<string, Timestamp> = {};
  const earlier: Record<string, Timestamp[]> = {};
  for (const [id, version] of [...versions].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (version.earlier.length > 0) earlier[id] = version.earlier;
    if (version.current === null) {
      deleted[id] = version.changedAt;
    } else if (isKept(version.current, version.changedAt)) {
      current.push(version.current);
      changed[id] = version.changedAt;
    }
  }
  return { current, changed, deleted, earlier };
}

/** Any later change to the same thing answers the question. */
function isOpen(clash: Clash, portfolio: Portfolio, { trades, movements }: Parts): boolean {
  if (clash.kind === 'cash') {
    return latestCash(portfolio)?.id === clash.keptId && portfolio.cashEntries.some(({ id }) => id === clash.otherId);
  }
  return (clash.kind === 'trade' ? trades : movements).get(clash.recordId)?.changedAt === clash.keptAt;
}

export function clashKey(clash: Clash): string {
  return clash.kind === 'cash' ? `cash ${clash.keptId} ${clash.otherId}` : `${clash.kind} ${clash.recordId} ${clash.keptAt} ${clash.otherAt}`;
}

// --- Trades ---

/**
 * One trade that reached both devices has two ids. The broker's reference shows it, whole or as a
 * statement's short code. The broker's own record outranks a typed one, and otherwise the later stays.
 */
function joinSameTrades(versions: Versions<TradeVersion>, clashes: Clash[]): void {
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

/** Sets aside the latest sales until none is larger than what was held. */
function setAsideOversold(versions: Versions<TradeVersion>): Set<string> {
  const aside = new Set<string>();
  const byInstrument = new Map<string, Trade[]>();
  for (const { current } of versions.values()) {
    if (current) byInstrument.set(current.trade.instrumentId, [...(byInstrument.get(current.trade.instrumentId) ?? []), current.trade]);
  }
  const changedAt = (trade: Trade) => versions.get(trade.id)?.changedAt ?? 0;
  for (let trades of byInstrument.values()) {
    trades = inIdOrder(trades);
    for (let problem = checkTrades(trades); problem; problem = checkTrades(trades)) {
      const { date } = problem;
      const latest = trades
        .filter((trade) => trade.side === 'sell' && trade.date <= date)
        .reduce((a, b) => (changedAt(b) >= changedAt(a) ? b : a));
      aside.add(latest.id);
      trades = trades.filter((trade) => trade !== latest);
    }
  }
  return aside;
}

// --- Money in and out ---

function isSameMovement(a: Movement, b: Movement): boolean {
  // A statement's number and the Transactions file's reference are two names for one payment.
  const isSameReference = a.reference === b.reference || isStatementNumberOf(a.reference, b.reference) || isStatementNumberOf(b.reference, a.reference);
  return isSameReference && plainText({ ...a, reference: null }) === plainText({ ...b, reference: null });
}

function joinSameMovements(versions: Versions<Movement>): void {
  joinTwins(versions, (a, b) => a.reference !== null && isSameMovement({ ...a, ...ANY_WORDING }, { ...b, ...ANY_WORDING })
    // A file can hold two alike, and gives each its own id. An id made in the app has no colon.
    && !(a.id.includes(':') && b.id.includes(':')), () => 0);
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

// --- Everything else ---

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

function byId<T extends { id: string }>(records: readonly T[]): Record<string, T> {
  return Object.fromEntries(records.map((record) => [record.id, record]));
}

function byTime(entries: CashEntry[]): CashEntry[] {
  return entries.sort((a, b) => a.enteredAt - b.enteredAt || (a.id < b.id ? -1 : 1));
}

function inIdOrder<T extends { id: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => (a.id < b.id ? -1 : 1));
}

function inFixedOrder(portfolio: Portfolio): Portfolio {
  return {
    ...portfolio, trades: inIdOrder(portfolio.trades), movements: inIdOrder(portfolio.movements), cashEntries: inIdOrder(portfolio.cashEntries),
  };
}
