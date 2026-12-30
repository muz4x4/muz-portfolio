import { timeAfter } from './changeLog';
import { isIndicator } from './instrument';
import { checkTrades, isDuplicateReference } from './position';
import { isNearSplit } from './splits';
import type { BrokerValues, CashEntry, Instrument, Movement, Portfolio, StockSplit, Trade, TypedPrice } from './types';
import { plainText } from './versions';

/**
 * Every change a user can make to their data. Each function returns a new portfolio and
 * leaves the old one untouched, so a change that fails part-way can never half-apply.
 */

export const EMPTY_PORTFOLIO: Portfolio = {
  instruments: {},
  trades: [],
  cashEntries: [],
  movements: [],
  splits: [],
  assets: [],
  valuations: [],
  assetOrder: [],
  watchlist: [],
  typedPrices: {},
  brokerNames: {},
  cashFileOn: null,
  removedTrades: {},
  changes: {
    trades: {}, deletedTrades: {}, movements: {}, deletedMovements: {}, splits: {}, deletedSplits: {},
    assets: {}, deletedAssets: {}, valuations: {}, deletedValuations: {}, assetOrder: null, watchlist: null,
  },
};

/** True until the user has entered anything of their own. */
export function isEmptyPortfolio({ trades, cashEntries, movements, watchlist, assets }: Portfolio): boolean {
  return trades.length + cashEntries.length + movements.length + watchlist.length + assets.length === 0;
}

export type EditResult = { ok: true; portfolio: Portfolio } | { ok: false; problem: string };

/** Adds a trade, or replaces the one with the same id. One from a broker's file keeps what the file gave. */
export function saveTrade(portfolio: Portfolio, instrument: Instrument, trade: Trade): EditResult {
  if (isDuplicateReference(portfolio.trades, trade)) {
    return { ok: false, problem: `A trade with reference ${trade.reference} was already added.` };
  }
  const existing = portfolio.trades.find(({ id }) => id === trade.id);
  const trades = [...portfolio.trades.filter(({ id }) => id !== trade.id), withOriginal(trade, existing)];
  const result = withTrades(portfolio, trades, trade.instrumentId);
  if (!result.ok) return result;
  const instruments = { ...result.portfolio.instruments, [instrument.id]: instrument };
  return { ok: true, portfolio: { ...result.portfolio, instruments } };
}

export function deleteTrade(portfolio: Portfolio, tradeId: string): EditResult {
  const trade = portfolio.trades.find((existing) => existing.id === tradeId);
  if (!trade) return { ok: true, portfolio };
  const result = withTrades(portfolio, portfolio.trades.filter((existing) => existing.id !== tradeId), trade.instrumentId);
  if (!result.ok) return result;
  const instrument = portfolio.instruments[trade.instrumentId];
  const left = dropUnused(result.portfolio, trade.instrumentId);
  if (trade.source !== 'file' || !instrument) return { ok: true, portfolio: left };
  const { original, ...rest } = trade;
  return { ok: true, portfolio: { ...left, removedTrades: { ...left.removedTrades, [tradeId]: { trade: { ...rest, ...original }, instrument } } } };
}

/** All of them or none. Sales go first, because without them the buys are never too few part-way. */
export function deleteTrades(portfolio: Portfolio, tradeIds: readonly string[]): EditResult {
  const chosen = portfolio.trades.filter(({ id }) => tradeIds.includes(id));
  const inOrder = [...chosen.filter(({ side }) => side === 'sell'), ...chosen.filter(({ side }) => side !== 'sell')];
  return inOrder.reduce<EditResult>((result, { id }) => (result.ok ? deleteTrade(result.portfolio, id) : result), { ok: true, portfolio });
}

function withOriginal({ original: _old, ...trade }: Trade, existing: Trade | undefined): Trade {
  if (existing?.source !== 'file') return trade;
  const original = existing.original ?? brokerValues(existing);
  return plainText(brokerValues(trade)) === plainText(original) ? trade : { ...trade, original };
}

function brokerValues({ side, units, priceEach, totalHome, date, reference }: Trade): BrokerValues {
  return { side, units, priceEach, totalHome, date, reference };
}

function withTrades(portfolio: Portfolio, trades: Trade[], instrumentId: string): EditResult {
  return checkSales({ ...portfolio, trades }, instrumentId);
}

function checkSales(portfolio: Portfolio, instrumentId: string): EditResult {
  const problem = checkTrades(portfolio.trades.filter((trade) => trade.instrumentId === instrumentId), portfolio.splits);
  if (problem) {
    return { ok: false, problem: `That would sell ${problem.sold} units on ${problem.date}, when only ${problem.held} were held.` };
  }
  return { ok: true, portfolio };
}

/** Adds a split. Refused beside another of the same stock, because counting one twice would be badly wrong. */
export function saveSplit(portfolio: Portfolio, split: StockSplit): EditResult {
  const near = portfolio.splits.find((other) => isNearSplit(split, other));
  if (near) return { ok: false, problem: `A split on ${near.date} was already added. Delete that one first if it’s wrong.` };
  return checkSales({ ...portfolio, splits: [...portfolio.splits, split] }, split.instrumentId);
}

/** Refused if sales made since then only fit because of it. */
export function deleteSplit(portfolio: Portfolio, splitId: string): EditResult {
  const split = portfolio.splits.find(({ id }) => id === splitId);
  if (!split) return { ok: true, portfolio };
  return checkSales({ ...portfolio, splits: portfolio.splits.filter((other) => other !== split) }, split.instrumentId);
}

/** The new balance always counts as the latest, even if another device with a fast clock set the last one. */
export function setCash(portfolio: Portfolio, entry: CashEntry): Portfolio {
  const enteredAt = timeAfter(latestCash(portfolio)?.enteredAt ?? null, entry.enteredAt);
  return { ...portfolio, cashEntries: [...portfolio.cashEntries, { ...entry, enteredAt }] };
}

export function latestCash(portfolio: Pick<Portfolio, 'cashEntries'>): CashEntry | null {
  return portfolio.cashEntries.reduce<CashEntry | null>(
    (latest, entry) => (latest === null || entry.enteredAt >= latest.enteredAt ? entry : latest),
    null,
  );
}

/** Adds a movement, or replaces the one with the same id. */
export function saveMovement(portfolio: Portfolio, movement: Movement): Portfolio {
  return { ...portfolio, movements: [...portfolio.movements.filter((existing) => existing.id !== movement.id), movement] };
}

export function deleteMovement(portfolio: Portfolio, movementId: string): Portfolio {
  return { ...portfolio, movements: portfolio.movements.filter((existing) => existing.id !== movementId) };
}

export function addToWatchlist(portfolio: Portfolio, instrument: Instrument): Portfolio {
  if (portfolio.watchlist.includes(instrument.id)) return portfolio;
  return {
    ...portfolio,
    instruments: { [instrument.id]: instrument, ...portfolio.instruments },
    watchlist: [...portfolio.watchlist, instrument.id],
  };
}

export function removeFromWatchlist(portfolio: Portfolio, instrumentId: string): Portfolio {
  const watchlist = portfolio.watchlist.filter((id) => id !== instrumentId);
  return dropUnused({ ...portfolio, watchlist }, instrumentId);
}

export function moveInWatchlist(portfolio: Portfolio, instrumentId: string, steps: number): Portfolio {
  // Prices and indicators show as two lists, so the other kind is stepped over.
  const { prices, indicators } = splitWatchlist(portfolio);
  const list = [prices, indicators].find((items) => items.some(({ id }) => id === instrumentId))?.map(({ id }) => id) ?? [];
  const from = list.indexOf(instrumentId);
  const to = from + steps;
  if (from < 0 || to < 0 || to >= list.length) return portfolio;
  const others = list.filter((id) => id !== instrumentId);
  const reordered = [...others.slice(0, to), instrumentId, ...others.slice(to)];
  return { ...portfolio, watchlist: portfolio.watchlist.map((id) => (list.includes(id) ? (reordered.shift() ?? id) : id)) };
}

/** The watchlist holds both, so that indicators are backed up and synced like the rest. Each keeps its own order. */
export function splitWatchlist({ watchlist, instruments }: Pick<Portfolio, 'watchlist' | 'instruments'>): { prices: Instrument[]; indicators: Instrument[] } {
  const watched = watchlist.flatMap((id) => instruments[id] ?? []);
  return { prices: watched.filter((item) => !isIndicator(item)), indicators: watched.filter(isIndicator) };
}

export function setTypedPrice(portfolio: Portfolio, instrumentId: string, typed: TypedPrice): Portfolio {
  const enteredAt = timeAfter(portfolio.typedPrices[instrumentId]?.enteredAt ?? null, typed.enteredAt);
  return { ...portfolio, typedPrices: { ...portfolio.typedPrices, [instrumentId]: { ...typed, enteredAt } } };
}

/** Forgets an instrument that is neither traded nor watched. */
export function dropUnused(portfolio: Portfolio, instrumentId: string): Portfolio {
  const isUsed =
    portfolio.watchlist.includes(instrumentId) || portfolio.trades.some((trade) => trade.instrumentId === instrumentId);
  if (isUsed) return portfolio;
  const { [instrumentId]: _instrument, ...instruments } = portfolio.instruments;
  const { [instrumentId]: _typed, ...typedPrices } = portfolio.typedPrices;
  const brokerNames = Object.fromEntries(Object.entries(portfolio.brokerNames).filter(([, id]) => id !== instrumentId));
  return { ...portfolio, instruments, typedPrices, brokerNames };
}
