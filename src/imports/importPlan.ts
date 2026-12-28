import {
  addDays, cashRecord, checkTrades, dropUnused, latestCash, setCash, type Instrument, type IsoDate, type Movement, type Portfolio, type Timestamp, type Trade,
} from '../domain';
import { isDealCode, isDealCodeOf, isSameDeal, isStatementNumberOf } from './dealCode';
import type { DateSpan, FileMovement, FileTrade, ImportFile } from './importedRecords';
import { checkStatement, combineStatements, IMPORTED_CASH, showDate, toCents, type StatementCash, type StatementContents } from './statements';

/** Everything in the files chosen together, with anything repeated between them taken once. */
export interface ImportContents {
  source: 'broker' | 'yahoo';
  trades: FileTrade[];
  movements: FileMovement[];
  watched: string[];
  tickerCodes: Map<string, string>;
  /** Daily statements, kept apart because the other files outrank them. Null without one. */
  statements: StatementContents | null;
  /** Trades from a Yahoo file chosen beside a broker's. They carry tickers. */
  yahooHints: FileTrade[];
  /** Lines that couldn't be used, each with its reason. */
  leftOut: string[];
  warnings: string[];
  /** The days the cash files cover between them. Null without one. */
  cashDays: DateSpan | null;
}

/**
 * Only the broker's own files count when both are chosen, because Yahoo's would be the same trades again.
 * A few days' statements are no full history, so beside those alone Yahoo's file still counts.
 */
export function combineFiles(files: readonly ImportFile[], portfolio: Portfolio): ImportContents {
  const trades = files.flatMap((file) => (file.kind === 'broker-trades' ? file.trades : []));
  const cashFiles = files.flatMap((file) => (file.kind === 'broker-cash' ? [file] : []));
  const yahoo = files.flatMap((file) => (file.kind === 'yahoo' ? [file] : []));
  const { statements, warnings } = combineStatements(files.flatMap((file) => (file.kind === 'broker-statement' ? [file] : [])));
  const isBroker = trades.length > 0 || cashFiles.length > 0 || yahoo.length === 0;
  const used = isBroker ? files.filter((file) => file.kind !== 'yahoo') : files;
  const uniqueTrades = unique(isBroker ? trades : yahoo.flatMap((file) => file.trades));

  const cashDays = joinSpans(cashFiles.map((file) => file.covers));
  const tradeCash = new Map(cashFiles.flatMap((file) => [...file.tradeCash]));
  const known = new Map([...portfolio.trades.map((trade) => [trade.reference, trade.totalHome] as const),
    ...uniqueTrades.map((trade) => [trade.reference, trade.totalHome ?? 0] as const)]);
  const fromStatements = [...portfolio.trades, ...(statements?.trades ?? [])].filter(({ reference }) => isDealCode(reference));
  const isOnStatement = ([reference, amount]: [string, number]) =>
    fromStatements.some((trade) => isDealCodeOf(trade.reference, reference) && Math.abs((trade.totalHome ?? 0) - Math.abs(amount)) < 0.005);
  const missing = [...tradeCash].filter((line) => !known.has(line[0]) && !isOnStatement(line)).length;
  if (missing > 0) warnings.push(`${count(missing, 'trade')} in your Transactions file ${missing === 1 ? 'isn’t' : 'aren’t'} in a Trade history file. Download Trade history for the same dates and choose them together.`);
  const different = [...tradeCash].filter(([reference, amount]) => Math.abs((known.get(reference) ?? Math.abs(amount)) - Math.abs(amount)) > 0.02).length;
  if (different > 0) warnings.push(`${count(different, 'trade')} ${different === 1 ? 'has a different total' : 'have different totals'} in the two files. The Trade history total is used.`);
  if (trades.length > 0 && cashFiles.length === 0) warnings.push('There’s no Transactions file, so money in and out won’t be loaded.');
  if (cashDays && portfolio.cashFileOn && cashDays.from > addDays(portfolio.cashFileOn, 1)) {
    warnings.push(`Your last Transactions file went up to ${showDate(portfolio.cashFileOn)}, and this one starts on ${showDate(cashDays.from)}. Anything between is missing, so download it again from the earlier date.`);
  }
  if (isBroker && yahoo.length > 0) warnings.push('The Yahoo file was used only to look up tickers, because your broker’s files hold the same trades.');

  return {
    source: isBroker ? 'broker' : 'yahoo',
    trades: uniqueTrades,
    statements,
    movements: unique(isBroker ? cashFiles.flatMap((file) => file.movements) : yahoo.flatMap((file) => file.movements)),
    watched: isBroker ? [] : [...new Set(yahoo.flatMap((file) => file.watched))],
    tickerCodes: new Map(files.flatMap((file) => (file.kind === 'broker-activity' ? [...file.tickers] : []))),
    yahooHints: yahoo.flatMap((file) => file.trades),
    leftOut: used.flatMap((file) => ('leftOut' in file ? file.leftOut : [])),
    warnings,
    cashDays,
  };
}

/** Something only the user can say. A yes means the file's version is used, except where noted. */
export type ImportQuestion =
  /** Is this saved trade the same one as in the file? No keeps both. */
  | { id: string; kind: 'same-trade'; saved: Trade; incoming: Trade }
  /** The saved one came from a file and now differs. No keeps the saved one. */
  | { id: string; kind: 'changed-trade'; saved: Trade; incoming: Trade }
  /** The file holds the buys behind a position the user typed as already held. No keeps the typed one and leaves those trades out. */
  | { id: string; kind: 'opening'; saved: Trade; incoming: Trade[] }
  /** A statement's trades may already be counted in a position typed as already held. Yes leaves them out, no adds them. */
  | { id: string; kind: 'in-opening'; saved: Trade; incoming: Trade[] }
  /** Trades and cash loaded from Yahoo that the broker's files don't explain. Yes removes them, no keeps them all. */
  | { id: string; kind: 'yahoo'; trades: Trade[]; movements: Movement[] }
  | { id: string; kind: 'same-movement' | 'changed-movement'; saved: Movement; incoming: Movement };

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
  /** What the files say cash should be. Null when they say nothing about it. */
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
  /** Safe to set unless the user says otherwise. */
  isSuggested: boolean;
}

const DAY = 86_400_000;
/** The slip, the file and other records can disagree by a day, because of time zones. */
const SAME_DAY = 1;
/** Close enough to be worth asking about. */
const NEAR_DAYS = 7;

/** Works out the result without changing anything, so the screen can show it and ask what isn't clear. */
export function planImport(portfolio: Portfolio, contents: ImportContents, choices: ImportChoices, now: Timestamp): ImportPlan {
  const questions: ImportQuestion[] = [];
  /** Records the question and gives its answer. Unanswered counts as no, and nothing can be saved until it is answered. */
  const ask = (question: ImportQuestion): boolean => {
    questions.push(question);
    return choices.answers[question.id] ?? false;
  };

  const instruments = { ...portfolio.instruments };
  const toTrades = (files: readonly FileTrade[]) => files.flatMap((trade) => {
    const instrument = choices.stocks[trade.stock];
    if (!instrument) return [];
    instruments[instrument.id] ??= instrument;
    return [toTrade(trade, instruments[instrument.id] ?? instrument)];
  });
  const { statements } = contents;
  // Statements go last, so whatever the other files settled stays settled.
  const trades = mergeInTurn(portfolio.trades, (saved) => mergeTrades(saved, toTrades(contents.trades), contents.source, ask),
    (saved) => mergeTrades(saved, toTrades(statements?.trades ?? []), 'statement', ask));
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

  const brokerTrades = [...(contents.source === 'broker' ? contents.trades : []), ...(statements?.trades ?? [])];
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
    const problem = checkTrades(result.trades.filter((trade) => trade.instrumentId === instrument.id));
    return problem ? [{ instrument, text: `sells ${problem.sold} on ${problem.date}, but only ${problem.held} were held by then` }] : [];
  });

  const statementCash = statements && checkStatement(result, statements);
  if (statementCash) result = { ...result, cashFileOn: statementCash.cashFileOn };
  const cash = cashFrom(contents, result, statementCash);
  if (cash && choices.withCash && cash.balance >= 0 && cash.balance !== latestCash(result)?.balance) {
    result = setCash(result, { id: `${IMPORTED_CASH}${now}`, balance: cash.balance, enteredAt: now, note: cash.statementOn ? 'From your broker’s statement' : 'From your broker’s files' });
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
  if (contents.statements && statementCash) {
    const { closing, printedOn } = contents.statements;
    return {
      balance: closing, shortOn, statementOn: printedOn, statementOutBy: portfolio.cashFileOn === null ? 0 : statementCash.outBy, isSuggested: !statementCash.isTypedSince,
    };
  }
  return record && { balance: toCents(record.balance), shortOn, statementOn: null, statementOutBy: 0, isSuggested: shortOn === null };
}

type Ask = (question: ImportQuestion) => boolean;

interface Merged<T> {
  records: T[];
  /** The ids of saved records the files hold just the same. */
  unchanged: Set<string>;
}

interface Changes<T> extends Merged<T> {
  added: T[];
  replaced: { saved: T; now: T }[];
}

/** Merges two lots, one after the other, and compares the result with what was saved before either. */
function mergeInTurn<T extends { id: string }>(saved: readonly T[], first: (saved: readonly T[]) => Merged<T>, second: (saved: readonly T[]) => Merged<T>): Changes<T> {
  const one = first(saved);
  const two = second(one.records);
  const before = new Map(saved.map((record) => [record.id, record]));
  const replaced = two.records.flatMap((now) => {
    const old = before.get(now.id);
    return old && old !== now ? [{ saved: old, now }] : [];
  });
  const settled = new Set(replaced.map(({ now }) => now.id));
  return {
    records: two.records,
    added: two.records.filter(({ id }) => !before.has(id)),
    replaced,
    unchanged: new Set([...one.unchanged, ...two.unchanged].filter((id) => before.has(id) && !settled.has(id))),
  };
}

/**
 * A trade from the broker has the final word over one the user typed or read from a photo.
 * Its reference settles which is which. Without that, the stock, day, units and money do.
 * A statement outranks what was typed too, but gives way to the broker's other files.
 */
function mergeTrades(saved: readonly Trade[], incoming: readonly Trade[], source: ImportContents['source'] | 'statement', ask: Ask): Merged<Trade> {
  const replacements = new Map<string, Trade>();
  const dropped = new Set<string>();
  const unmatched: Trade[] = [];
  const matched = new Set<Trade>();
  const unchanged = new Set<string>();

  const byKey = new Map<string, Trade>();
  for (const trade of saved) for (const key of keysOf(trade)) byKey.set(key, trade);

  for (const trade of incoming) {
    const match = keysOf(trade).map((key) => byKey.get(key)).find((found) => found !== undefined)
      ?? saved.find((other) => !matched.has(other) && isSameDeal(other, trade, other.instrumentId === trade.instrumentId));
    if (match) matched.add(match);
    if (!match) unmatched.push(trade);
    // Yahoo's copy of a trade never outranks what the broker's file has already settled, and nor does a statement's.
    else if (hasSameValues(match, trade) || (source === 'yahoo' && match.reference !== null) || (source === 'statement' && isSettled(match))) unchanged.add(match.id);
    else if (match.source === 'typed' || isRoundedCopy(match, trade) || ask({ id: `changed ${match.id}`, kind: 'changed-trade', saved: match, incoming: trade })) {
      replacements.set(match.id, { ...trade, id: match.id });
    } else unchanged.add(match.id);
  }

  // Whatever has the broker's own reference is settled. The rest may be a file's trade in other words.
  const incomingKeys = new Set(incoming.flatMap(keysOf));
  const loose = saved.filter((trade) => trade.side !== 'opening' && !matched.has(trade) && !keysOf(trade).some((key) => incomingKeys.has(key))
    && (source === 'yahoo' || !(trade.source === 'file' && trade.reference !== null)));
  const taken = new Set<Trade>();
  const settle = (trade: Trade, match: Trade) => {
    taken.add(match);
    // The broker's record outranks Yahoo's, so Yahoo's copy of it is simply left out.
    if (source === 'yahoo') unchanged.add(trade.id);
    else replacements.set(trade.id, { ...match, id: trade.id });
  };
  const unsure: Trade[] = [];
  for (const trade of loose) {
    const match = closest(trade, unmatched.filter((other) => !taken.has(other) && isSureMatch(trade, other)));
    if (match) settle(trade, match);
    // Yahoo's leftovers get one question between them, not one each.
    else if (source === 'yahoo' || !isYahoos(trade)) unsure.push(trade);
  }
  for (const trade of unsure) {
    const match = closest(trade, unmatched.filter((other) => !taken.has(other) && isPossibleMatch(trade, other)));
    if (match && ask({ id: `same ${trade.id} ${match.id}`, kind: 'same-trade', saved: trade, incoming: match })) settle(trade, match);
  }
  let fresh = unmatched.filter((trade) => !taken.has(trade));

  for (const opening of saved.filter((trade) => trade.side === 'opening')) {
    if (source === 'statement') {
      // One day's trades can't stand in for the whole position, only be part of it.
      const inside = fresh.filter((trade) => trade.instrumentId === opening.instrumentId && trade.date <= opening.date);
      if (inside.length > 0 && ask({ id: `in-opening ${opening.id}`, kind: 'in-opening', saved: opening, incoming: inside })) fresh = fresh.filter((trade) => !inside.includes(trade));
      continue;
    }
    const counted = countedInOpening(opening, fresh);
    if (counted.length === 0) continue;
    if (ask({ id: `opening ${opening.id}`, kind: 'opening', saved: opening, incoming: counted })) dropped.add(opening.id);
    else fresh = fresh.filter((trade) => !counted.includes(trade));
  }

  return {
    records: [...saved.filter((trade) => !dropped.has(trade.id)).map((trade) => replacements.get(trade.id) ?? trade), ...fresh],
    unchanged,
  };
}

/** The file's trades that a typed "Already hold" probably includes: same stock, or the same units under another ticker. */
function countedInOpening(opening: Trade, trades: readonly Trade[]): Trade[] {
  const before = trades.filter((trade) => trade.date <= opening.date);
  const own = before.filter((trade) => trade.instrumentId === opening.instrumentId);
  if (own.length > 0) return own;
  const units = new Map<string, number>();
  for (const { instrumentId, side, units: count } of before) units.set(instrumentId, (units.get(instrumentId) ?? 0) + (side === 'sell' ? -count : count));
  const [same, another] = [...units].filter(([, held]) => Math.abs(held - opening.units) < 1e-6).map(([id]) => id);
  return same === undefined || another !== undefined ? [] : before.filter((trade) => trade.instrumentId === same);
}

function mergeMovements(saved: readonly Movement[], incoming: readonly Movement[], ask: Ask): Merged<Movement> {
  const replacements = new Map<string, Movement>();
  const unmatched: Movement[] = [];
  const unchanged = new Set<string>();

  for (const movement of incoming) {
    const match = saved.find((other) => other.id === movement.id || (hasReference(other, movement) && other.amount === movement.amount));
    const isSame = match?.amount === movement.amount && match.date === movement.date;
    if (!match) unmatched.push(movement);
    // A changed kind or note is the user's own label, so it stays.
    else if (isStatementNumberOf(match.reference, movement.reference) && isSame) replacements.set(match.id, { ...match, reference: movement.reference });
    else if (isSame || isStatementNumberOf(movement.reference, match.reference)) unchanged.add(match.id);
    else if (ask({ id: `changed ${match.id}`, kind: 'changed-movement', saved: match, incoming: movement })) replacements.set(match.id, { ...movement, id: match.id });
    else unchanged.add(match.id);
  }

  const taken = new Set<Movement>();
  const settle = (movement: Movement, match: Movement) => {
    taken.add(match);
    replacements.set(movement.id, { ...match, id: movement.id, kind: movement.kind });
  };
  const loose = saved.filter((movement) => movement.reference === null);
  const nearby = (movement: Movement, days: number) => unmatched.find((other) => !taken.has(other) && other.amount === movement.amount && daysApart(movement, other) <= days);
  const unsure = loose.filter((movement) => {
    const match = nearby(movement, SAME_DAY);
    if (match) settle(movement, match);
    return !match;
  });
  for (const movement of unsure) {
    const match = nearby(movement, NEAR_DAYS);
    if (match && ask({ id: `same ${movement.id} ${match.id}`, kind: 'same-movement', saved: movement, incoming: match })) settle(movement, match);
  }

  return {
    records: [...saved.map((movement) => replacements.get(movement.id) ?? movement), ...unmatched.filter((movement) => !taken.has(movement))],
    unchanged,
  };
}

/** Loaded from Yahoo, and not since matched to the broker's own record. */
function isYahoos({ source, reference }: Trade | Movement): boolean {
  return source === 'file' && reference === null;
}

/** Loaded from the broker's own history, which nothing outranks. */
function isSettled({ source, reference }: Trade): boolean {
  return source === 'file' && reference !== null && !isDealCode(reference);
}

/** A statement's record of the same trade, right but for its price, which a statement rounds to the cent. */
function isRoundedCopy(saved: Trade, trade: Trade): boolean {
  return isDealCode(saved.reference) && !isDealCode(trade.reference) && hasSameValues({ ...saved, priceEach: trade.priceEach }, trade);
}

/** What identifies a trade for certain. An edited trade keeps its id, and a slip shares its broker's reference. */
function keysOf(trade: Trade): string[] {
  const reference = trade.reference?.trim().toUpperCase();
  return [`id ${trade.id}`, ...(reference ? [`reference ${reference}`] : [])];
}

function hasSameValues(a: Trade, b: Trade): boolean {
  return a.instrumentId === b.instrumentId && a.side === b.side && a.date === b.date && a.units === b.units
    && Math.abs(a.totalHome - b.totalHome) < 0.005 && (a.priceEach === b.priceEach || isClose(a.priceEach, b.priceEach, 1e-6));
}

function isSureMatch(a: Trade, b: Trade): boolean {
  return a.instrumentId === b.instrumentId && a.side === b.side && a.units === b.units && daysApart(a, b) <= SAME_DAY
    && (isClose(a.priceEach, b.priceEach, 0.005) || isClose(a.totalHome, b.totalHome, 0.03));
}

/** The same trade with something mistyped, or under another ticker. */
function isPossibleMatch(a: Trade, b: Trade): boolean {
  if (a.side !== b.side) return false;
  const isSameMoney = isClose(a.totalHome, b.totalHome, 0.03);
  if (a.instrumentId !== b.instrumentId) return a.units === b.units && daysApart(a, b) <= SAME_DAY && isSameMoney;
  return (a.units === b.units && daysApart(a, b) <= NEAR_DAYS) || (daysApart(a, b) <= SAME_DAY && isSameMoney);
}

function closest(trade: Trade, candidates: readonly Trade[]): Trade | null {
  const distance = (other: Trade) => daysApart(trade, other) + Math.abs(other.totalHome - trade.totalHome) / (trade.totalHome || 1);
  return candidates.reduce<Trade | null>((best, other) => (best === null || distance(other) < distance(best) ? other : best), null);
}

function isClose(a: number | null, b: number | null, share: number): boolean {
  return a !== null && b !== null && Math.abs(a - b) <= share * Math.max(Math.abs(a), Math.abs(b));
}

function daysApart(a: { date: string }, b: { date: string }): number {
  return Math.abs(Date.parse(a.date) - Date.parse(b.date)) / DAY;
}

function hasReference(a: Movement, b: Movement): boolean {
  return (a.reference !== null && a.reference === b.reference) || isStatementNumberOf(a.reference, b.reference) || isStatementNumberOf(b.reference, a.reference);
}

function toTrade(trade: FileTrade, instrument: Instrument): Trade {
  const { id, side, units, date, time, reference, totalHome } = trade;
  if (totalHome === null) throw new Error('Work out the A$ totals first, with addHomeTotals.');
  return {
    id, instrumentId: instrument.id, side, units, totalHome, date, reference, source: 'file', enteredAt: time,
    // A price in another currency would be read as this one's, so leave it unknown.
    priceEach: trade.currency === instrument.currency ? trade.priceEach : null,
  };
}

function toMovement({ time, ...movement }: FileMovement): Movement {
  return { ...movement, source: 'file', enteredAt: time };
}

function unique<T extends { id: string }>(records: readonly T[]): T[] {
  return [...new Map(records.map((record) => [record.id, record])).values()];
}

/** Leaves a hole between two files to the user's own eye, since the dates chosen are usually one run. */
function joinSpans(spans: readonly DateSpan[]): DateSpan | null {
  return spans.reduce<DateSpan | null>((all, span) => all === null ? span : {
    from: span.from < all.from ? span.from : all.from, to: span.to > all.to ? span.to : all.to,
  }, null);
}

function count(number: number, word: string): string {
  return `${number} ${word}${number === 1 ? '' : 's'}`;
}

/** Fills in A$ totals a file didn't give, at each day's exchange rate. Trades with no rate are left out and named. */
export function addHomeTotals(
  contents: ImportContents, rateOn: (currency: FileTrade['currency'], date: string) => number | null,
): ImportContents {
  const leftOut = [...contents.leftOut];
  const trades = contents.trades.flatMap((trade) => {
    if (trade.totalHome !== null) return [trade];
    const rate = rateOn(trade.currency, trade.date);
    if (rate !== null) return [{ ...trade, totalHome: Math.round(trade.units * trade.priceEach * rate * 100) / 100 }];
    leftOut.push(`${trade.stock}, ${trade.date}: no exchange rate for that day`);
    return [];
  });
  return { ...contents, trades, leftOut };
}
