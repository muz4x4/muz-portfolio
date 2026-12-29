import { cashNow } from './cashRecord';
import { tradesByInstrument, type Holding } from './portfolioSummary';
import { buildPosition } from './position';
import type { IsoDate, Movement, MovementKind, Portfolio } from './types';

/**
 * Everything that went in, came out and was made or lost, set against what there is now:
 *
 *   money in − money out + already held + profit = cash + stocks
 *
 * All amounts are in the home currency.
 */
export interface MoneySummary {
  moneyIn: number;
  /** How much was paid out, so normally above zero. */
  moneyOut: number;
  /** Cost of positions held before the records began. They were paid for with money that was never recorded. */
  openingCost: number;
  /** Profit on the stocks still held. */
  heldProfit: number;
  /** Profit on everything sold, including stocks no longer held. */
  salesProfit: number;
  dividends: number;
  /** Fees, interest and corrections. */
  other: number;
  /** What the records say there should be. */
  expected: number;
  stocks: number;
  cash: number | null;
  /** Whether `cash` comes from these same records. Then it always agrees with them, which proves nothing. */
  isCashWorkedOut: boolean;
  /** What there is now, less what there should be. Null without a typed cash balance to check. */
  gap: number | null;
  isBalanced: boolean;
  /** Holdings with no price, which are counted at their cost. */
  countedAtCost: number;
}

/** Forgives rounding to the cent across years of trades. */
const TOLERANCE = 1;

export function summariseMoney(
  portfolio: Portfolio,
  holdings: readonly Pick<Holding, 'position' | 'value'>[],
): MoneySummary {
  const totalOf = (kind: MovementKind) => totalAmount(portfolio.movements.filter((movement) => movement.kind === kind));
  const moneyIn = totalOf('money-in');
  const moneyOut = 0 - totalOf('money-out');
  const dividends = totalOf('dividend');
  const other = totalOf('other');

  let openingCost = 0;
  for (const trade of portfolio.trades) if (trade.side === 'opening') openingCost += trade.totalHome;

  let salesProfit = 0;
  for (const trades of tradesByInstrument(portfolio).values()) salesProfit += buildPosition(trades).salesProfit;

  let stocks = 0;
  let heldCost = 0;
  let countedAtCost = 0;
  for (const { position, value } of holdings) {
    stocks += value ?? position.costHome;
    heldCost += position.costHome;
    if (value === null) countedAtCost += 1;
  }
  const heldProfit = stocks - heldCost;

  const expected = moneyIn - moneyOut + openingCost + heldProfit + salesProfit + dividends + other;
  const now = cashNow(portfolio);
  const cash = now?.balance ?? null;
  const isCashWorkedOut = now?.source === 'records';
  const gap = cash === null || isCashWorkedOut ? null : cash + stocks - expected;
  return {
    moneyIn, moneyOut, openingCost, heldProfit, salesProfit, dividends, other, expected, stocks, cash, isCashWorkedOut, gap,
    isBalanced: gap !== null && Math.abs(gap) < TOLERANCE,
    countedAtCost,
  };
}

export function totalAmount(movements: readonly Movement[]): number {
  return movements.reduce((total, movement) => total + movement.amount, 0);
}

export interface FinancialYear {
  /** Such as `2025–26`, for 1 July 2025 to 30 June 2026. */
  name: string;
  /** Newest first. */
  movements: Movement[];
}

/** Splits movements into Australian financial years, newest first. */
export function byFinancialYear(movements: readonly Movement[]): FinancialYear[] {
  const years: FinancialYear[] = [];
  for (const movement of newestFirst(movements)) {
    const name = financialYear(movement.date);
    const latest = years.at(-1);
    if (latest?.name === name) latest.movements.push(movement);
    else years.push({ name, movements: [movement] });
  }
  return years;
}

export function newestFirst(movements: readonly Movement[]): Movement[] {
  return [...movements].sort((a, b) => b.date.localeCompare(a.date) || b.enteredAt - a.enteredAt);
}

function financialYear(date: IsoDate): string {
  const [year = 0, month = 1] = date.split('-').map(Number);
  const start = month >= 7 ? year : year - 1;
  return `${start}–${String(start + 1).slice(-2)}`;
}
