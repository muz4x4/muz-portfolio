import { latestCash } from './portfolio';
import { checkTrades } from './position';
import { inUnitsNow } from './splitRecord';
import type { Clash, SetAsideTrade, UserData } from './syncRecord';
import type { Asset, CashEntry, Instrument, IsoDate, Movement, Portfolio, StockSplit, Timestamp, Trade, TradeVersion, TypedPrice, Valuation } from './types';
import type { Noted, Single, Versions } from './versions';

/**
 * Merging the copies on two devices, record by record. The rules (CLAUDE.md, section 7):
 * the latest change to a record wins, a deletion is a change, and nothing is lost without
 * the user being asked. Every device that merges the same copies, in any order, must get
 * the same answer, or two devices would undo each other for ever.
 */

/** Everything the devices share, taken apart so that each kind can be merged on its own. */
export interface Parts {
  trades: Versions<TradeVersion>;
  movements: Versions<Movement>;
  splits: Versions<StockSplit>;
  assets: Versions<Asset>;
  valuations: Versions<Valuation>;
  assetOrder: Single<string[]>;
  cash: Noted<CashEntry>;
  prices: Noted<TypedPrice>;
  names: Noted<string>;
  watchlist: Single<string[]>;
  cashFile: Single<IsoDate | null>;
  instruments: Record<string, Instrument>;
  removed: Record<string, TradeVersion>;
}

export function takeApart({ portfolio, sync }: UserData): Parts {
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

  return {
    trades,
    movements: toVersions(portfolio.movements, changes.movements, changes.deletedMovements, sync.earlier.movements),
    splits: toVersions(portfolio.splits, changes.splits, changes.deletedSplits, sync.earlier.splits),
    assets: toVersions(portfolio.assets, changes.assets, changes.deletedAssets, sync.earlier.assets),
    valuations: toVersions(portfolio.valuations, changes.valuations, changes.deletedValuations, sync.earlier.valuations),
    assetOrder: { value: portfolio.assetOrder, changedAt: changes.assetOrder, earlier: sync.earlier.assetOrder },
    cash: { items: byId(portfolio.cashEntries), times: sync.noted.cash },
    prices: { items: portfolio.typedPrices, times: sync.noted.prices },
    names: { items: portfolio.brokerNames, times: sync.noted.names },
    watchlist: { value: portfolio.watchlist, changedAt: changes.watchlist, earlier: sync.earlier.watchlist },
    // Before version 0.6.0 nothing noted when a cash file was loaded.
    cashFile: { value: portfolio.cashFileOn, changedAt: sync.noted.cashFile ?? (portfolio.cashFileOn === null ? null : 0), earlier: sync.earlier.cashFile },
    instruments: portfolio.instruments,
    removed: portfolio.removedTrades,
  };
}

function toVersions<T extends { id: string; enteredAt: Timestamp }>(
  records: readonly T[], changed: Record<string, Timestamp>, deleted: Record<string, Timestamp>, earlier: Record<string, Timestamp[]>,
): Versions<T> {
  const versions: Versions<T> = new Map();
  for (const [id, changedAt] of Object.entries(deleted)) versions.set(id, { changedAt, current: null, earlier: earlier[id] ?? [] });
  for (const record of records) versions.set(record.id, { changedAt: changed[record.id] ?? record.enteredAt, current: record, earlier: earlier[record.id] ?? [] });
  return versions;
}

export function putTogether(parts: Parts, clashes: readonly Clash[]): UserData {
  const splits = list(parts.splits);
  const aside = setAsideOversold(parts.trades, splits.current);
  const setAside: SetAsideTrade[] = [];
  const trades = list(parts.trades, (version, changedAt) => {
    if (!aside.has(version.trade.id)) return true;
    setAside.push({ ...version, changedAt });
    return false;
  });
  const movements = list(parts.movements);
  const assets = list(parts.assets);
  const valuations = list(parts.valuations);

  const known = { ...parts.instruments };
  for (const { instrument } of trades.current) known[instrument.id] ??= instrument;
  const used = new Set([...trades.current.map(({ trade }) => trade.instrumentId), ...parts.watchlist.value]);
  const keepUsed = <T>(items: Record<string, T>) => Object.fromEntries(Object.entries(items).filter(([id]) => used.has(id)));

  const portfolio: Portfolio = {
    instruments: keepUsed(known),
    trades: trades.current.map(({ trade }) => trade),
    movements: movements.current,
    splits: splits.current,
    assets: assets.current,
    valuations: valuations.current,
    assetOrder: parts.assetOrder.value,
    cashEntries: byTime(Object.values(parts.cash.items)),
    watchlist: parts.watchlist.value,
    typedPrices: keepUsed(parts.prices.items),
    brokerNames: Object.fromEntries(Object.entries(parts.names.items).filter(([, id]) => used.has(id))),
    cashFileOn: parts.cashFile.value,
    // One that is back in the list is no longer removed.
    removedTrades: Object.fromEntries(Object.entries(parts.removed).filter(([id]) => !Object.hasOwn(trades.changed, id))),
    changes: {
      trades: trades.changed, deletedTrades: trades.deleted, movements: movements.changed, deletedMovements: movements.deleted,
      splits: splits.changed, deletedSplits: splits.deleted,
      assets: assets.changed, deletedAssets: assets.deleted, valuations: valuations.changed, deletedValuations: valuations.deleted,
      assetOrder: parts.assetOrder.changedAt, watchlist: parts.watchlist.changedAt,
    },
  };
  const open = new Map(clashes.filter((clash) => isOpen(clash, portfolio, parts)).map((clash) => [clashKey(clash), clash]));
  return {
    portfolio,
    sync: {
      earlier: {
        trades: trades.earlier, movements: movements.earlier, splits: splits.earlier, assets: assets.earlier, valuations: valuations.earlier,
        assetOrder: parts.assetOrder.earlier, watchlist: parts.watchlist.earlier, cashFile: parts.cashFile.earlier,
      },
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
export function isOpen(clash: Clash, portfolio: Portfolio, parts: Parts): boolean {
  if (clash.kind === 'cash') {
    return latestCash(portfolio)?.id === clash.keptId && portfolio.cashEntries.some(({ id }) => id === clash.otherId);
  }
  // Not worth asking while its asset is deleted. If the asset comes back, so does the question.
  if (clash.kind === 'valuation') {
    const assetId = (parts.valuations.get(clash.recordId)?.current ?? clash.other)?.assetId;
    if (!portfolio.assets.some(({ id }) => id === assetId)) return false;
  }
  return { trade: parts.trades, movement: parts.movements, split: parts.splits, asset: parts.assets, valuation: parts.valuations }[clash.kind].get(clash.recordId)?.changedAt === clash.keptAt;
}

export function clashKey(clash: Clash): string {
  return clash.kind === 'cash' ? `cash ${clash.keptId} ${clash.otherId}` : `${clash.kind} ${clash.recordId} ${clash.keptAt} ${clash.otherAt}`;
}

/** Sets aside the latest sales until none is larger than what was held. */
function setAsideOversold(versions: Versions<TradeVersion>, splits: readonly StockSplit[]): Set<string> {
  const aside = new Set<string>();
  const byInstrument = new Map<string, Trade[]>();
  for (const { current } of versions.values()) {
    if (current) byInstrument.set(current.trade.instrumentId, [...(byInstrument.get(current.trade.instrumentId) ?? []), current.trade]);
  }
  const changedAt = (trade: Trade) => versions.get(trade.id)?.changedAt ?? 0;
  for (let trades of byInstrument.values()) {
    trades = inIdOrder(trades);
    for (let problem = checkTrades(trades, splits); problem; problem = checkTrades(trades, splits)) {
      const { date } = problem;
      // A sale that is only the broker's record of a split is not the one at fault.
      const real = new Set(inUnitsNow(trades, splits).map(({ id }) => id));
      const sales = trades.filter((trade) => trade.side === 'sell' && trade.date <= date);
      const atFault = sales.filter(({ id }) => real.has(id));
      const latest = (atFault.length > 0 ? atFault : sales).reduce((a, b) => (changedAt(b) >= changedAt(a) ? b : a));
      aside.add(latest.id);
      trades = trades.filter((trade) => trade !== latest);
    }
  }
  return aside;
}

export function byId<T extends { id: string }>(records: readonly T[]): Record<string, T> {
  return Object.fromEntries(records.map((record) => [record.id, record]));
}

export function byTime(entries: CashEntry[]): CashEntry[] {
  return entries.sort((a, b) => a.enteredAt - b.enteredAt || (a.id < b.id ? -1 : 1));
}

export function inIdOrder<T extends { id: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => (a.id < b.id ? -1 : 1));
}
