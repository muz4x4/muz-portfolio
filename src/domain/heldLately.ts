import { localDate } from './dates';
import { tradesByInstrument } from './portfolioSummary';
import type { Instrument, Portfolio, Timestamp } from './types';

const TWO_WEEKS = 14 * 86_400_000;

/** Stocks with a live price that are held now or were traded in the last two weeks: what a 1D or 5D total is made of. */
export function heldLately(portfolio: Portfolio, now: Timestamp): Instrument[] {
  const since = localDate(now - TWO_WEEKS);
  const trades = tradesByInstrument(portfolio);
  return Object.values(portfolio.instruments).filter(({ id, priceSource }) => {
    const own = trades.get(id) ?? [];
    const units = own.reduce((sum, trade) => sum + (trade.side === 'sell' ? -trade.units : trade.units), 0);
    return priceSource === 'feed' && (units > 1e-9 || own.some((trade) => trade.date >= since));
  });
}
