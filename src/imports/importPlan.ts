import {
  cashRecord, checkTrades, dropUnused, isCashWorkedOut, latestCash, setCash, type Instrument, type IsoDate, type Movement, type Portfolio, type Timestamp, type Trade,
} from '../domain';
import type { ImportContents } from './importContents';
import type { FileMovement, FileTrade } from './importedRecords';
import { isYahoos, type ImportQuestion, type Merged } from './importMatching';
import { mergeMovements } from './mergeMovements';
import { mergeSlips } from './mergeSlips';
import { mergeTrades } from './mergeTrades';
import { FROM_SLIP } from './slip';
import { checkStatement, IMPORTED_CASH, toCents, type StatementCash } from './statements';

export interface ImportChoices {
  /** By the name the file uses. */
  stocks: Readonly<Record<string, Instrument>>;
  /** By question id. */
  answers: Readonly<Record<string, boolean>>;
  /** Yahoo's cash lines are often only a balance, so they are the user's choice. */
  withMovements: boolean;
  withCash: boolean;
}

export interface ImportPlan {
  /** What the data would become. Saved whole, or not at all. */
  portfolio: Portfolio;
  addedTrades: Trade[];
  replacedTrades: { saved: Trade; now: Trade }[];
  addedMovements: Movement[];
  replacedMovements: { saved: Movement; now: Movement }[];
  /** Already here and just the same. */
  unchanged: number;
  questions: ImportQuestion[];
  /** Reasons it can't be saved. */
  problems: { instrument: Instrument; text: string }[];
  /** What the files say about cash. Null when they say nothing. */
  cash: ImportedCash | null;
}

export interface ImportedCash {
  balance: number;
  /** The first day the records spend more than there was. */
  shortOn: IsoDate | null;
  /** The day of the statement whose closing cash this is. Null when it is worked out from the records. */
  statementOn: IsoDate | null;
  /** How far that statement is from the records of someone who has loaded their history. Zero when they agree. */
  statementOutBy: number;
  /** Cash follows the records by itself, so there is nothing to set. */
  isWorkedOut: boolean;
  /** The typed balance with a slip's trades added, not a figure from the broker. */
  isFromTyped: boolean;
  /** Safe to set unless the user says otherwise. */
  isSuggested: boolean;
}

/** Works out the result without changing anything, so the screen can show it and ask what isn't clear. */
export function planImport(portfolio: Portfolio, contents: ImportContents, choices: ImportChoices, now: Timestamp): ImportPlan {
  const questions: ImportQuestion[] = [];
  /** Records the question and gives its answer. Unanswered counts as no, and nothing can be saved until it is answered. */
  const ask = (question: ImportQuestion): boolean => {
    questions.push(question);
    return choices.answers[question.id] ?? false;
  };

  const instruments = { ...portfolio.instruments };
  const toTrades = (files: readonly FileTrade[], source: Trade['source'] = 'file') => files.flatMap((trade) => {
    const instrument = choices.stocks[trade.stock];
    if (!instrument) return [];
    instruments[instrument.id] ??= instrument;
    return [toTrade(trade, instruments[instrument.id] ?? instrument, source)];
  });
  const { statements } = contents;
  // Statements go after the other files, so whatever those settled stays settled, and slips give way to both.
  // A slip counts as typed, so the next file or statement replaces it without a question.
  const trades = mergeInTurn(portfolio.trades, (saved) => mergeTrades(saved, toTrades(contents.trades), contents.source, ask),
    (saved) => mergeTrades(saved, toTrades(statements?.trades ?? []), 'statement', ask),
    (saved) => mergeSlips(saved, toTrades(contents.slips, 'typed'), ask));
  const movements = mergeInTurn(portfolio.movements, (saved) => mergeMovements(saved, choices.withMovements ? contents.movements.map(toMovement) : [], ask),
    (saved) => mergeMovements(saved, (statements?.movements ?? []).map(toMovement), ask));
  const fromYahoo = {
    // A statement covers a day or so, which says nothing about the rest.
    trades: contents.trades.length > 0 ? trades.records.filter(isYahoos) : [],
    movements: contents.cashDays ? movements.records.filter(isYahoos) : [],
  };
  if (contents.source === 'broker' && fromYahoo.trades.length + fromYahoo.movements.length > 0 && ask({ id: 'yahoo', kind: 'yahoo', ...fromYahoo })) {
    trades.records = trades.records.filter((trade) => !fromYahoo.trades.includes(trade));
    movements.records = movements.records.filter((movement) => !fromYahoo.movements.includes(movement));
  }

  const brokerTrades = [...(contents.source === 'broker' ? contents.trades : []), ...(statements?.trades ?? []), ...contents.slips];
  const names = Object.entries(choices.stocks).filter(([name]) => brokerTrades.some((trade) => trade.stock === name));
  let result: Portfolio = {
    ...portfolio,
    instruments,
    trades: trades.records,
    movements: movements.records,
    brokerNames: { ...portfolio.brokerNames, ...Object.fromEntries(names.map(([name, instrument]) => [name, instrument.id])) },
    // An older file loaded again doesn't make cash any older.
    cashFileOn: contents.cashDays && contents.cashDays.to > (portfolio.cashFileOn ?? '') ? contents.cashDays.to : portfolio.cashFileOn,
  };
  // A trade moved from one ticker to another can leave the first with nothing.
  for (const id of new Set(portfolio.trades.map((trade) => trade.instrumentId))) result = dropUnused(result, id);

  const problems = Object.values(instruments).flatMap((instrument) => {
    const problem = checkTrades(result.trades.filter((trade) => trade.instrumentId === instrument.id), result.splits);
    return problem ? [{ instrument, text: `sells ${problem.sold} on ${problem.date}, but only ${problem.held} were held by then` }] : [];
  });

  const statementCash = statements && checkStatement(result, statements);
  if (statementCash) result = { ...result, cashFileOn: statementCash.cashFileOn };
  const cash = cashFrom(contents, result, statementCash) ?? cashAfterSlips(result, trades.added.filter(({ id }) => id.startsWith(FROM_SLIP)));
  if (cash && !cash.isWorkedOut && choices.withCash && cash.balance >= 0 && cash.balance !== latestCash(result)?.balance) {
    result = setCash(result, { id: `${IMPORTED_CASH}${now}`, balance: cash.balance, enteredAt: now, note: cash.statementOn ? 'From your broker’s statement' : cash.isFromTyped ? 'After trades from a screenshot' : 'From your broker’s files' });
  }

  const isSame = trades.added.length + trades.replaced.length + movements.added.length + movements.replaced.length === 0
    && trades.records.length === portfolio.trades.length && movements.records.length === portfolio.movements.length && result.cashEntries === portfolio.cashEntries
    && result.cashFileOn === portfolio.cashFileOn;
  return {
    portfolio: isSame ? portfolio : result,
    addedTrades: trades.added,
    replacedTrades: trades.replaced,
    addedMovements: movements.added,
    replacedMovements: movements.replaced,
    unchanged: trades.unchanged.size + movements.unchanged.size,
    questions,
    problems,
    cash,
  };
}

/** A statement's closing cash is the broker's own figure, so it outranks one worked out from records older than it. */
function cashFrom(contents: ImportContents, portfolio: Portfolio, statementCash: StatementCash | null): ImportedCash | null {
  const record = contents.cashDays && cashRecord(portfolio);
  const shortOn = record?.shortOn ?? null;
  const isWorkedOut = isCashWorkedOut(portfolio);
  if (contents.statements && statementCash) {
    const { closing, printedOn } = contents.statements;
    return {
      balance: closing, shortOn, statementOn: printedOn, statementOutBy: portfolio.cashFileOn === null ? 0 : statementCash.outBy, isWorkedOut, isFromTyped: false, isSuggested: !statementCash.isTypedSince,
    };
  }
  return record && { balance: toCents(record.balance), shortOn, statementOn: null, statementOutBy: 0, isWorkedOut, isFromTyped: false, isSuggested: shortOn === null };
}

/** A slip's trade moves cash that is worked out from the records. A typed balance needs the user's word. */
function cashAfterSlips(portfolio: Portfolio, added: readonly Trade[]): ImportedCash | null {
  const typed = latestCash(portfolio);
  if (added.length === 0) return null;
  const about = { shortOn: null, statementOn: null, statementOutBy: 0 };
  if (isCashWorkedOut(portfolio)) return { ...about, balance: toCents(cashRecord(portfolio).balance), isWorkedOut: true, isFromTyped: false, isSuggested: true };
  if (!typed) return null;
  const change = added.reduce((sum, { side, totalHome }) => sum + (side === 'sell' ? totalHome : -totalHome), 0);
  // A balance typed after a trade probably counts it already.
  return { ...about, balance: toCents(typed.balance + change), isWorkedOut: false, isFromTyped: true, isSuggested: added.every(({ enteredAt }) => enteredAt > typed.enteredAt) };
}

interface Changes<T> extends Merged<T> {
  added: T[];
  replaced: { saved: T; now: T }[];
}

/** Merges each lot in turn, and compares the result with what was saved before any of them. */
function mergeInTurn<T extends { id: string }>(saved: readonly T[], ...merges: ((saved: readonly T[]) => Merged<T>)[]): Changes<T> {
  let records = saved;
  const alike: string[] = [];
  for (const merge of merges) {
    const merged = merge(records);
    records = merged.records;
    alike.push(...merged.unchanged);
  }
  const before = new Map(saved.map((record) => [record.id, record]));
  const replaced = records.flatMap((now) => {
    const old = before.get(now.id);
    return old && old !== now ? [{ saved: old, now }] : [];
  });
  const settled = new Set(replaced.map(({ now }) => now.id));
  return {
    records: [...records],
    added: records.filter(({ id }) => !before.has(id)),
    replaced,
    unchanged: new Set(alike.filter((id) => before.has(id) && !settled.has(id))),
  };
}

function toTrade(trade: FileTrade, instrument: Instrument, source: Trade['source']): Trade {
  const { id, side, units, date, time, reference, totalHome } = trade;
  if (totalHome === null) throw new Error('Work out the A$ totals first, with addHomeTotals.');
  return {
    id, instrumentId: instrument.id, side, units, totalHome, date, reference, source, enteredAt: time,
    // A price in another currency would be read as this one's, so leave it unknown.
    priceEach: trade.currency === instrument.currency ? trade.priceEach : null,
  };
}

function toMovement({ time, ...movement }: FileMovement): Movement {
  return { ...movement, source: 'file', enteredAt: time };
}
