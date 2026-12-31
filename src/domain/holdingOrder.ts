import type { Holding } from './portfolioSummary';

/** How Home lists the shares, in the order a tap moves through them. */
export const HOLDING_ORDERS = ['value', 'profit', 'name'] as const;
export type HoldingOrder = (typeof HOLDING_ORDERS)[number];

/** The order saved from last time, or by value when there is none this version knows. */
export function readHoldingOrder(saved: unknown): HoldingOrder {
  return HOLDING_ORDERS.find((order) => order === saved) ?? 'value';
}

export function nextHoldingOrder(order: HoldingOrder): HoldingOrder {
  return HOLDING_ORDERS[(HOLDING_ORDERS.indexOf(order) + 1) % HOLDING_ORDERS.length] ?? 'value';
}

/**
 * Takes the holdings as `summarise` gives them, largest value first, which also settles any tie.
 * Profit is the dollars made over the summary's range. One that isn't known goes last, below the losses.
 */
export function orderHoldings(holdings: readonly Holding[], order: HoldingOrder): readonly Holding[] {
  if (order === 'value') return holdings;
  if (order === 'name') return [...holdings].sort((a, b) => a.instrument.symbol.localeCompare(b.instrument.symbol, 'en', { numeric: true }));
  const known = holdings.filter(({ gain }) => gain !== null);
  return [...known.sort((a, b) => (b.gain?.amount ?? 0) - (a.gain?.amount ?? 0)), ...holdings.filter(({ gain }) => gain === null)];
}
