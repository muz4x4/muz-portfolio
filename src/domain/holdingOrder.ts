import type { Holding } from './portfolioSummary';
import { heldGain } from './valuation';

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

/** What each share on Home shows: its value or its price on the top line, or its value beside the profit on only the units still held. */
export const HOLDING_VIEWS = ['value', 'price', 'held'] as const;
export type HoldingView = (typeof HOLDING_VIEWS)[number];

/** The view saved from last time. Before 0.40.0 only whether the price came first was saved. */
export function readHoldingView(saved: unknown, wasPriceFirst = false): HoldingView {
  return HOLDING_VIEWS.find((view) => view === saved) ?? (wasPriceFirst ? 'price' : 'value');
}

/** The same holdings with the profit on what is still held, since it was bought, in place of the gain over a range. */
export function withHeldGain(holdings: readonly Holding[]): Holding[] {
  return holdings.map((holding) => ({ ...holding, gain: heldGain(holding) }));
}

/**
 * Takes the holdings as `summarise` gives them, largest value first, which also settles any tie.
 * Profit is each one's gain, in dollars. One that isn't known goes last, below the losses.
 */
export function orderHoldings(holdings: readonly Holding[], order: HoldingOrder): readonly Holding[] {
  if (order === 'value') return holdings;
  if (order === 'name') return [...holdings].sort((a, b) => a.instrument.symbol.localeCompare(b.instrument.symbol, 'en', { numeric: true }));
  const known = holdings.filter(({ gain }) => gain !== null);
  return [...known.sort((a, b) => (b.gain?.amount ?? 0) - (a.gain?.amount ?? 0)), ...holdings.filter(({ gain }) => gain === null)];
}
