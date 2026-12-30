import { withLivePrice } from './analysis';
import { addDays } from './dates';
import { exchangeDate } from './marketHours';
import { tradesByInstrument, type MarketView } from './portfolioSummary';
import { averagePaidIn, buildPosition, inTradeOrder } from './position';
import { readSignal } from './priceSignal';
import { findBigMoves } from './settling';
import { isLeftOver } from './splitRecord';
import type { PlanShare } from './tradePlan';
import type { DailySeries, Portfolio, Quote, Timestamp, Trade } from './types';

/** Shares held now, ready to plan with, and the symbols of what can't be: anything without a price, and coins, which don't come in whole units. */
export function listPlanShares(portfolio: Portfolio, market: MarketView, now: Timestamp): { shares: PlanShare[]; leftOut: string[]; isPriceMissing: boolean } {
  const shares: PlanShare[] = [];
  const leftOut: string[] = [];
  let isPriceMissing = false;
  for (const [id, trades] of tradesByInstrument(portfolio)) {
    const instrument = portfolio.instruments[id];
    const position = buildPosition(trades);
    if (!instrument || position.units === 0) continue;
    const quote = market.quoteOf(id);
    const rate = market.rateOf(instrument.currency);
    if (!quote?.price || rate === null || instrument.kind !== 'stock') {
      leftOut.push(instrument.symbol);
      isPriceMissing ||= instrument.kind === 'stock';
      continue;
    }
    shares.push({
      instrument,
      units: position.units,
      price: quote.price,
      priceHome: quote.price * rate,
      ...readPrices(market.historyOf(id), quote, now),
      sincePaid: percentFrom(averagePaidIn(instrument.currency, position), quote.price),
      sinceSold: percentFrom(lastSalePrice(trades), quote.price),
    });
  }
  return { shares, leftOut, isPriceMissing };
}

/** Longer than any holiday. RSI across a gap in the prices would mean nothing. */
const LONGEST_GAP_DAYS = 7;

function readPrices(history: DailySeries | null, { price, time, extended }: Quote, now: Timestamp): Pick<PlanShare, 'signal' | 'drop' | 'jump'> {
  const date = exchangeDate(time);
  const last = history?.closes.at(-1)?.date;
  if (!history || last === undefined || last < addDays(date, -LONGEST_GAP_DAYS)) return { signal: null, drop: null, jump: null };
  const days = withLivePrice(history.closes, { date, price });
  // Results often come out while the market is closed, so a move then counts too.
  const latest = extended ? withLivePrice(days, { date: exchangeDate(extended.time), price: extended.price }) : days;
  return { signal: readSignal(days.map(({ close }) => close)), ...findBigMoves(latest, exchangeDate(now)) };
}

/** In today's units, as the trades are. A split's leftover cash is no sale. */
function lastSalePrice(trades: readonly Trade[]): number | null {
  return inTradeOrder(trades).findLast((trade) => trade.side === 'sell' && !isLeftOver(trade))?.priceEach ?? null;
}

const percentFrom = (before: number | null, price: number): number | null => (before ? (price / before - 1) * 100 : null);
