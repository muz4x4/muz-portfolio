import { addDays } from './dates';
import { incomeBetween } from './moneyFlows';
import type { PortfolioSummary } from './portfolioSummary';
import { rangeStart, type Range } from './range';
import type { IsoDate, Movement, Portfolio } from './types';
import type { Gain, TotalGain } from './valuation';

type Names = Pick<Portfolio, 'movements' | 'brokerNames'>;

/**
 * The stock a dividend came from, or null. A broker's line names it as its trades do, such as `Demo Company One
 * DIVIDEND 100@0.1`, and the user has said which stock each of those names is. Some lines
 * say DISTRIBUTION instead. Anything else is left unmatched, never guessed.
 */
function stockOf(note: string | null, brokerNames: Names['brokerNames']): string | null {
  const name = /^(.+) (?:DIVIDEND|DISTRIBUTION)\b/i.exec(note ?? '')?.[1];
  return name !== undefined && Object.hasOwn(brokerNames, name) ? (brokerNames[name] ?? null) : null;
}

/** What each stock paid in dividends, by instrument id. `after` leaves out that day and any before it. */
export function dividendsByStock({ movements, brokerNames }: Names, after: IsoDate | null = null): ReadonlyMap<string, number> {
  const totals = new Map<string, number>();
  for (const { kind, amount, date, note } of movements) {
    if (kind !== 'dividend' || (after !== null && date <= after)) continue;
    const id = stockOf(note, brokerNames);
    if (id !== null) totals.set(id, (totals.get(id) ?? 0) + amount);
  }
  return totals;
}

/** Each dividend a stock paid, oldest first. They add up to its `dividendsByStock`. */
export function dividendsOf({ movements, brokerNames }: Names, instrumentId: string): Movement[] {
  return movements
    .filter(({ kind, note }) => kind === 'dividend' && stockOf(note, brokerNames) === instrumentId)
    .sort((a, b) => a.date.localeCompare(b.date) || a.enteredAt - b.enteredAt);
}

const startOf = (range: Range, today: IsoDate) => (range === '1D' ? addDays(today, -1) : rangeStart(range, today));

/** The percentage stays measured against the money in shares, which a dividend isn't. */
export function withDividend<T extends Gain | null>(gain: T, dividends = 0): T {
  return gain && { ...gain, amount: gain.amount + dividends };
}

/** A gain on stocks over a range, with every dividend and other fee of the same days, so that it agrees with the profit graph. */
export function withIncome(gain: TotalGain, { movements }: Pick<Portfolio, 'movements'>, range: Range, today: IsoDate): TotalGain {
  const { dividends, other } = incomeBetween(movements, startOf(range, today), range === '1D' ? today : null);
  return { ...gain, amount: gain.amount + dividends + other };
}

/** The same for Home: each stock with its own dividends, and the total with all of them and the other fees. */
export function summaryWithIncome(summary: PortfolioSummary, portfolio: Names, range: Range, today: IsoDate): PortfolioSummary {
  const dividends = dividendsByStock(portfolio, startOf(range, today));
  return {
    ...summary,
    gain: withIncome(summary.gain, portfolio, range, today),
    holdings: summary.holdings.map((holding) => ({ ...holding, gain: withDividend(holding.gain, dividends.get(holding.instrument.id)) })),
  };
}
