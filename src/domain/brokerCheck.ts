import type { Holding, MarketView } from './portfolioSummary';
import { averagePaidIn } from './position';
import type { Instrument } from './types';

/** One stock as a broker's list of positions shows it, in the stock's own currency. */
export interface BrokerLine {
  instrument: Instrument;
  units: number;
  /** Null when a price paid was never recorded, or was in another currency. */
  average: number | null;
  bookCost: number | null;
  value: number | null;
  profit: number | null;
}

/** Totals are in the home currency, and count only stocks where everything is known. */
export interface BrokerCheck {
  lines: BrokerLine[];
  bookCost: number;
  value: number;
  /** As the broker works it out: the profit in each stock's own currency, at today's exchange rate. */
  profit: number;
  /** The same stocks, measured against what was really paid in the home currency. */
  realProfit: number;
  /** Real profit less the broker's: exchange rate moves since each buy, and fees. */
  difference: number;
  /** Symbols missing from the totals. */
  leftOut: string[];
}

/**
 * The holdings worked out the broker's way, so the two can be compared. A broker turns both cost and
 * value into the home currency at today's rate, which hides what the exchange rate did since buying.
 */
export function brokerCheck(holdings: readonly Holding[], market: Pick<MarketView, 'quoteOf' | 'rateOf'>): BrokerCheck {
  const sums = { bookCost: 0, value: 0, realCost: 0 };
  const lines: BrokerLine[] = [];
  const leftOut: string[] = [];

  for (const { instrument, position } of [...holdings].sort((a, b) => a.instrument.name.localeCompare(b.instrument.name))) {
    const { units, averageOwn } = position;
    const average = averageOwn ?? averagePaidIn(instrument.currency, position);
    const price = market.quoteOf(instrument.id)?.price;
    const rate = market.rateOf(instrument.currency);
    const bookCost = average === null ? null : units * average;
    const value = price === undefined ? null : units * price;
    const profit = bookCost === null || value === null ? null : value - bookCost;
    lines.push({ instrument, units, average, bookCost, value, profit });

    if (bookCost === null || value === null || rate === null) {
      leftOut.push(instrument.symbol);
      continue;
    }
    sums.bookCost += bookCost * rate;
    sums.value += value * rate;
    sums.realCost += position.costHome;
  }

  const { bookCost, value, realCost } = sums;
  return { lines, bookCost, value, profit: value - bookCost, realProfit: value - realCost, difference: bookCost - realCost, leftOut };
}
