import { buildPosition, inTradeOrder, tradesOf, type Instrument, type Portfolio, type Trade } from '../domain';
import type { FileTrade, StatementFile } from './importedRecords';
import { toCents } from './statements';

/** What a statement's trades did to one stock. */
export interface StockChange {
  instrument: Instrument;
  unitsBefore: number;
  unitsAfter: number;
  /** Average cost in A$. Null when none was held. */
  averageBefore: number | null;
  averageAfter: number | null;
  /** Profit on what it sold, or null if it sold nothing. */
  salesProfit: number | null;
}

/**
 * Works out what a loaded statement did to each stock on it, from the records themselves. So it can be asked at any
 * time and on any device. A stock is left out if its trades are no longer here as the statement gave them.
 * `newIds` are what the statement added. Without them, everything on it counts, whichever record came first.
 */
export function listStockChanges(portfolio: Portfolio, { trades }: StatementFile, newIds: readonly string[] | null = null): StockChange[] {
  const counted = trades.filter(({ id }) => newIds === null || newIds.includes(id));
  return [...new Set(counted.map(({ stock }) => stock))].flatMap((stock) => {
    const lines = counted.filter((line) => line.stock === stock);
    const saved = lines.map((line) => findSaved(portfolio, line));
    const found = new Set(saved.flatMap((trade) => (trade ? [trade.id] : [])));
    const [first] = saved;
    const instrument = first && portfolio.instruments[first.instrumentId];
    // Two lines that fit one record can't be told apart.
    if (!instrument || found.size !== lines.length) return [];

    const lastDay = lines.reduce((latest, { date }) => (date > latest ? date : latest), '');
    // In the units of that day, as the statement has them, whatever has split since.
    const then = { trades: portfolio.trades, splits: portfolio.splits.filter(({ date }) => date <= lastDay) };
    const ordered = inTradeOrder(tradesOf(then, instrument.id));
    const upTo = ordered.slice(0, ordered.findLastIndex(({ id }) => found.has(id)) + 1);
    const before = buildPosition(upTo.filter(({ id }) => !found.has(id)));
    const after = buildPosition(upTo);
    return [{
      instrument, unitsBefore: before.units, unitsAfter: after.units, averageBefore: before.averageHome, averageAfter: after.averageHome,
      salesProfit: lines.some(({ side }) => side === 'sell') ? after.salesProfit - before.salesProfit : null,
    }];
  });
}

/** What the statement added to cash, less what it took. */
export function cashChange({ trades, movements }: StatementFile, newIds: readonly string[]): number {
  const bySide = ({ side, totalHome }: FileTrade) => (side === 'sell' ? totalHome ?? 0 : -(totalHome ?? 0));
  const isNew = ({ id }: { id: string }) => newIds.includes(id);
  return toCents(trades.filter(isNew).reduce((sum, trade) => sum + bySide(trade), 0) + movements.filter(isNew).reduce((sum, { amount }) => sum + amount, 0));
}

/** A trade typed or read from a screenshot keeps its own id once a statement confirms it, but takes the statement's figures. */
function findSaved({ trades, brokerNames }: Portfolio, line: FileTrade): Trade | undefined {
  return trades.find(({ id }) => id === line.id) ?? trades.find((trade) => trade.instrumentId === brokerNames[line.stock] && trade.side === line.side
    && trade.units === line.units && trade.date === line.date && toCents(trade.totalHome) === toCents(line.totalHome ?? 0));
}
