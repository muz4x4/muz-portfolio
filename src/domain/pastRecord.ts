import { readAssets } from './assets';
import { cashByDay, hasCashRecords, isCashWorkedOut } from './cashRecord';
import { localDate } from './dates';
import { incomeBetween } from './moneyFlows';
import { tradesByInstrument } from './portfolioSummary';
import { buildPosition } from './position';
import type { IsoDate, Portfolio, Timestamp } from './types';

/** What the portfolio was worth at one moment, in the home currency. */
export interface HistoryPoint {
  time: Timestamp;
  stocks: number;
  cash: number;
  /** Stocks and cash together. */
  value: number;
  /** The user's other assets. Never part of the profit. */
  assets: number;
  /** Everything: the value and the assets. */
  total: number;
  /** Made or lost since the start: on stocks, sold ones included, with dividends and other fees. Money in or out never changes it. */
  profit: number;
}

export type Worth = Omit<HistoryPoint, 'time'>;
type PriceOf = (instrumentId: string) => number | null;

/** The records replayed, so any past day can be looked up. Null when there are none. The first dates are null for a part with none. */
export function readRecord(portfolio: Portfolio) {
  const cash = cashSteps(portfolio);
  const stocks = [...tradesByInstrument(portfolio)].map(([id, trades]) => {
    const dates = [...new Set(trades.map((trade) => trade.date))].sort();
    return { id, steps: dates.map((date) => ({ date, value: buildPosition(trades.filter((trade) => trade.date <= date)) })) };
  });
  const income = [...new Set(portfolio.movements.map(({ date }) => date))].sort().map((date) => {
    const { dividends, other } = incomeBetween(portfolio.movements, null, date);
    return { date, value: dividends + other };
  });
  const firstDate = [...stocks.map(({ steps }) => steps), cash.steps].flatMap((steps) => steps[0]?.date ?? []).sort()[0];
  const assets = readAssets(portfolio);
  if (firstDate === undefined && assets.firstDate === null) return null;

  function worthOn(date: IsoDate, priceOf: PriceOf, atCost: Set<string>): Worth {
    let held = 0;
    let profit = stepOn(income, date) ?? 0;
    for (const { id, steps } of stocks) {
      const position = stepOn(steps, date);
      if (!position) continue;
      profit += position.salesProfit;
      if (position.units === 0) continue;
      const price = priceOf(id);
      if (price === null) atCost.add(id);
      const value = price === null ? position.costHome : position.units * price;
      held += value;
      profit += value - position.costHome;
    }
    const balance = stepOn(cash.steps, date) ?? 0;
    const value = held + balance;
    const owned = assets.worthOn(date);
    return { stocks: held, cash: balance, value, assets: owned, total: value + owned, profit };
  }
  return { firstDate: firstDate ?? null, assetsFrom: assets.firstDate, worthOn, cashFrom: cash.from };
}

interface Step<T> {
  date: IsoDate;
  value: T;
}

/** The value set on a date, or on the last one before it. */
function stepOn<T>(steps: readonly Step<T>[], date: IsoDate): T | null {
  return steps.findLast((step) => step.date <= date)?.value ?? null;
}

/**
 * Cash after each day that changed it. Where a broker's file is loaded, only the records count, and an
 * override shows only as the cash now. With money in typed by hand, the records count up to the last
 * movement, then any balance typed since. With no such records, only typed balances count.
 */
function cashSteps(portfolio: Portfolio): { steps: Step<number>[]; from: IsoDate | null } {
  if (isCashWorkedOut(portfolio)) return { steps: cashByDay(portfolio), from: null };
  const typed = [...portfolio.cashEntries]
    .sort((a, b) => a.enteredAt - b.enteredAt)
    .map((entry) => ({ date: localDate(entry.enteredAt), value: entry.balance }));
  if (!hasCashRecords(portfolio)) return { steps: typed, from: typed[0]?.date ?? null };

  const covered = portfolio.movements.reduce((latest, { date }) => (date > latest ? date : latest), '');
  const since = typed.filter((entry) => entry.date > covered);
  const firstTyped = since[0]?.date ?? '9999';
  return { steps: [...cashByDay(portfolio).filter(({ date }) => date < firstTyped), ...since], from: null };
}
