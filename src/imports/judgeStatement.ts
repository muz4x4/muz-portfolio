import type { Portfolio, Timestamp } from '../domain';
import { addHomeTotals, combineFiles, type ImportContents } from './importContents';
import type { StatementFile } from './importedRecords';
import { planImport, type ImportPlan } from './importPlan';
import { toCents } from './statements';
import { listStocks, type StockName } from './stockNames';

/** Why a statement needs the user. */
export type Doubt =
  | { reason: 'new-stock'; names: string[] }
  | { reason: 'maybe-here' | 'oversold' | 'no-history' | 'older' | 'replaces' }
  /** The statement's closing cash, less what the records come to. */
  | { reason: 'cash'; outBy: number };

export type Judgement =
  /** Everything on it is here already. */
  | { verdict: 'here' }
  | { verdict: 'clear'; plan: ImportPlan }
  | { verdict: 'unclear'; doubt: Doubt };

/**
 * Whether a statement can load with nobody looking. It can only when the result has been proved: every
 * stock is known, nothing is in question, and its closing cash is what the records then come to, to the
 * cent. A statement missing in between, or anything counted twice, would throw that out.
 */
export function judgeStatement(portfolio: Portfolio, statement: StatementFile, now: Timestamp): Judgement {
  const { contents, stocks } = openStatement(portfolio, statement);
  const names = stocks.filter(({ isKnown }) => !isKnown).map(({ name }) => name);
  if (names.length > 0) return unclear({ reason: 'new-stock', names });

  const known = Object.fromEntries(stocks.flatMap(({ name, suggestion }) => (suggestion ? [[name, suggestion]] : [])));
  const plan = planImport(portfolio, contents, { stocks: known, answers: {}, withMovements: true, withCash: false }, now);
  if (plan.questions.length > 0) return unclear({ reason: 'maybe-here' });
  if (plan.problems.length > 0) return unclear({ reason: 'oversold' });
  if (plan.portfolio === portfolio) return { verdict: 'here' };
  if (portfolio.cashFileOn === null) return unclear({ reason: 'no-history' });
  if (plan.cash === null) return unclear({ reason: 'older' });
  if (plan.cash.statementOutBy !== 0) return unclear({ reason: 'cash', outBy: plan.cash.statementOutBy });
  // The final word over what the user typed is theirs to see first, unless it says the same.
  if (!plan.replacedTrades.every(isOnlyConfirmed) || plan.replacedMovements.length > 0) return unclear({ reason: 'replaces' });
  return { verdict: 'clear', plan };
}

/** What was typed or read from a slip, and the statement now has in the same words. Its short code differs, and its price is rounded. */
function isOnlyConfirmed({ saved, now }: ImportPlan['replacedTrades'][number]): boolean {
  return saved.source === 'typed' && saved.instrumentId === now.instrumentId && saved.side === now.side && saved.units === now.units
    && saved.date === now.date && toCents(saved.totalHome) === toCents(now.totalHome);
}

/** Gets one ready to load. It always gives its A$ totals, so no exchange rate is needed. */
export function openStatement(portfolio: Portfolio, statement: StatementFile): { contents: ImportContents; stocks: StockName[] } {
  const contents = addHomeTotals(combineFiles([statement], portfolio), () => null);
  return { contents, stocks: listStocks(contents.statements?.trades ?? [], portfolio, { codes: contents.tickerCodes, yahooTrades: [] }) };
}

const unclear = (doubt: Doubt): Judgement => ({ verdict: 'unclear', doubt });
