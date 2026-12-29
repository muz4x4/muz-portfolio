import { isSameDeal } from './dealCode';
import { saveTrade, type EditResult } from './portfolio';
import type { Instrument, Portfolio, Trade } from './types';

/** A trade from a broker's file that the user has corrected or deleted. */
export interface UserChange {
  instrument: Instrument;
  /** The trade as the broker's file gave it. */
  broker: Trade;
  /** The trade as the user left it. Null if they deleted it. */
  yours: Trade | null;
}

/** Every one that still differs from the broker's own record, newest trade first. */
export function listUserChanges({ trades, removedTrades, instruments }: Portfolio): UserChange[] {
  const corrected = trades.flatMap((trade): UserChange[] => {
    const instrument = instruments[trade.instrumentId];
    return trade.original && instrument ? [{ instrument, broker: asBrokerGave(trade), yours: trade }] : [];
  });
  // Loading a file again can bring back a deleted trade, perhaps under another id.
  const isBack = (removed: Trade) => trades.some((trade) => trade.id === removed.id || isSameDeal(trade, removed, trade.instrumentId === removed.instrumentId));
  const deleted = Object.values(removedTrades).filter(({ trade }) => !isBack(trade)).map(({ trade, instrument }): UserChange => ({ instrument, broker: trade, yours: null }));
  return [...corrected, ...deleted].sort((a, b) => b.broker.date.localeCompare(a.broker.date) || (a.broker.id < b.broker.id ? -1 : 1));
}

/** Goes back to what the broker's file gave. Refused if the other trades no longer allow it. */
export function putBack(portfolio: Portfolio, tradeId: string): EditResult {
  const change = listUserChanges(portfolio).find(({ broker }) => broker.id === tradeId);
  if (!change) return { ok: true, portfolio };
  const result = saveTrade(portfolio, portfolio.instruments[change.instrument.id] ?? change.instrument, change.broker);
  if (!result.ok) return result;
  const { [tradeId]: _back, ...removedTrades } = result.portfolio.removedTrades;
  return { ok: true, portfolio: { ...result.portfolio, removedTrades } };
}

function asBrokerGave({ original, ...trade }: Trade): Trade {
  return { ...trade, ...original };
}
