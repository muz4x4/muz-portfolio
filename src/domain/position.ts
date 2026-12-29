import { HOME_CURRENCY } from './instrument';
import { inUnitsNow } from './splitRecord';
import { splitsOf, unitsNow } from './splits';
import type { CurrencyCode, IsoDate, StockSplit, Trade } from './types';

/** What is held of one instrument, worked out from its trades. */
export interface Position {
  units: number;
  /** Cost of the units still held, in the home currency. */
  costHome: number;
  averageHome: number | null;
  /** Average price in the instrument's own currency. Null if any purchase has no price recorded. */
  averageOwn: number | null;
  /** Profit on everything sold so far, against the average cost at the time. */
  salesProfit: number;
  /** Units still held from each purchase, by trade id. */
  unitsLeft: Map<string, number>;
}

export interface TradeProblem {
  kind: 'oversold';
  date: IsoDate;
  /** In the units of that date. */
  held: number;
  sold: number;
}

/** Smaller than any real holding. Hides the tiny errors of decimal arithmetic, such as 0.3 - 0.1 - 0.2. */
const DUST = 1e-9;

/** Oldest first. On one day, an opening position comes first, then the order trades were entered. */
export function inTradeOrder(trades: readonly Trade[]): Trade[] {
  return [...trades].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      Number(b.side === 'opening') - Number(a.side === 'opening') ||
      a.enteredAt - b.enteredAt,
  );
}

/**
 * Average-cost method: a buy re-averages the cost, and a sale takes the same share
 * from every earlier purchase, so it never changes the average.
 *
 * The trades must be in today's units, as `tradesOf` and `tradesByInstrument` give them.
 */
export function buildPosition(trades: readonly Trade[]): Position {
  let units = 0;
  let costHome = 0;
  let costOwn: number | null = 0;
  let salesProfit = 0;
  let unitsLeft = new Map<string, number>();

  for (const trade of inTradeOrder(trades)) {
    if (trade.side === 'sell') {
      const share = units > 0 ? Math.min(trade.units / units, 1) : 0;
      salesProfit += trade.totalHome - costHome * share;
      units -= trade.units;
      costHome *= 1 - share;
      if (costOwn !== null) costOwn *= 1 - share;
      unitsLeft = new Map([...unitsLeft].map(([id, left]) => [id, left * (1 - share)]));
      if (units < DUST) {
        units = 0;
        costHome = 0;
        costOwn = 0;
      }
    } else {
      units += trade.units;
      costHome += trade.totalHome;
      costOwn = costOwn === null || trade.priceEach === null ? null : costOwn + trade.units * trade.priceEach;
      unitsLeft.set(trade.id, trade.units);
    }
  }

  return {
    units,
    costHome,
    averageHome: units > 0 ? costHome / units : null,
    averageOwn: units > 0 && costOwn !== null ? costOwn / units : null,
    salesProfit,
    unitsLeft,
  };
}

/** The average price paid, to set beside prices in this currency. Null rather than a guess at an old exchange rate. */
export function averagePaidIn(currency: CurrencyCode, { averageHome, averageOwn }: Pick<Position, 'averageHome' | 'averageOwn'>): number | null {
  return currency === HOME_CURRENCY ? averageHome : averageOwn;
}

/** Finds the first sale that is larger than what was held on its date. Takes one stock's trades just as they were saved. */
export function checkTrades(trades: readonly Trade[], splits: readonly StockSplit[]): TradeProblem | null {
  let held = 0;
  for (const trade of inTradeOrder(inUnitsNow(trades, splits))) {
    if (trade.side === 'sell') {
      if (trade.units > held + DUST) {
        const perUnitThen = unitsNow(1, trade.date, splitsOf(splits, trade.instrumentId));
        return { kind: 'oversold', date: trade.date, held: held / perUnitThen, sold: trade.units / perUnitThen };
      }
      held -= trade.units;
    } else {
      held += trade.units;
    }
  }
  return null;
}

export function isDuplicateReference(existing: readonly Trade[], candidate: Trade): boolean {
  const reference = tidyReference(candidate.reference);
  if (!reference) return false;
  return existing.some(
    (trade) =>
      trade.id !== candidate.id &&
      trade.instrumentId === candidate.instrumentId &&
      tidyReference(trade.reference) === reference,
  );
}

export function tidyReference(reference: string | null): string {
  return (reference ?? '').trim().toUpperCase();
}
