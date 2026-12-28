import {
  addDays, cashRecord, checkTrades, dropUnused, latestCash, setCash, type Instrument, type Movement, type Portfolio, type Timestamp, type Trade,
} from '../domain';
import type { DateSpan, FileMovement, FileTrade, ImportFile } from './importedRecords';

/** Everything in the files chosen together, with anything repeated between them taken once. */
export interface ImportContents {
  source: 'broker' | 'yahoo';
  trades: FileTrade[];
  movements: FileMovement[];
  watched: string[];
  tickerCodes: Map<string, string>;
  /** Trades from a Yahoo file chosen beside a broker's. Used for their tickers only, never added. */
  yahooHints: FileTrade[];
  /** Lines that couldn't be used, each with its reason. */
  leftOut: string[];
  warnings: string[];
  /** The days the cash files cover between them. Null without one. */
  cashDays: DateSpan | null;
}

/** Only the broker's own files count when both are chosen, because Yahoo's would be the same trades again. */
export function combineFiles(files: readonly ImportFile[], portfolio: Portfolio): ImportContents {
  const trades = files.flatMap((file) => (file.kind === 'broker-trades' ? file.trades : []));
  const cashFiles = files.flatMap((file) => (file.kind === 'broker-cash' ? [file] : []));
  const yahoo = files.flatMap((file) => (file.kind === 'yahoo' ? [file] : []));
  const isBroker = trades.length > 0 || cashFiles.length > 0;
  const used = isBroker ? files.filter((file) => file.kind !== 'yahoo') : files;
  const uniqueTrades = unique(isBroker ? trades : yahoo.flatMap((file) => file.trades));

  const cashDays = joinSpans(cashFiles.map((file) => file.covers));
  const warnings: string[] = [];
  const tradeCash = new Map(cashFiles.flatMap((file) => [...file.tradeCash]));
  const known = new Map([...portfolio.trades.map((trade) => [trade.reference, trade.totalHome] as const),
    ...uniqueTrades.map((trade) => [trade.reference, trade.totalHome ?? 0] as const)]);
  const missing = [...tradeCash.keys()].filter((reference) => !known.has(reference)).length;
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
    movements: unique(isBroker ? cashFiles.flatMap((file) => file.movements) : yahoo.flatMap((file) => file.movements)),
    watched: isBroker ? [] : [...new Set(yahoo.flatMap((file) => file.watched))],
    tickerCodes: new Map(files.flatMap((file) => (file.kind === 'broker-activity' ? [...file.tickers] : []))),
    yahooHints: isBroker ? yahoo.flatMap((file) => file.trades) : [],
    leftOut: used.flatMap((file) => ('leftOut' in file ? file.leftOut : [])),
    warnings,
    cashDays,
  };
}

/** Something only the user can say. A yes always means the file's version is used. */
export type ImportQuestion =
  /** Is this saved trade the same one as in the file? No keeps both. */
  | { id: string; kind: 'same-trade'; saved: Trade; incoming: Trade }
  /** The saved one came from a file and now differs. No keeps the saved one. */
  | { id: string; kind: 'changed-trade'; saved: Trade; incoming: Trade }
  /** The file holds the buys behind a position the user typed as already held. No keeps the typed one and leaves those trades out. */
  | { id: string; kind: 'opening'; saved: Trade; incoming: Trade[] }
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
  /** What the records say cash should be. Null when the files say nothing about cash. */
  cash: { balance: number; shortOn: string | null } | null;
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
  const incoming = contents.trades.flatMap((trade) => {
    const instrument = choices.stocks[trade.stock];
    if (!instrument) return [];
    instruments[instrument.id] ??= instrument;
    return [toTrade(trade, instruments[instrument.id] ?? instrument)];
  });
  const trades = mergeTrades(portfolio.trades, incoming, contents.source, ask);
  const movements = mergeMovements(
    portfolio.movements, choices.withMovements ? contents.movements.map(toMovement) : [], ask,
  );
  const fromYahoo = {
    trades: contents.trades.length > 0 ? trades.records.filter(isYahoos) : [],
    movements: contents.cashDays ? movements.records.filter(isYahoos) : [],
  };
  if (contents.source === 'broker' && fromYahoo.trades.length + fromYahoo.movements.length > 0 && ask({ id: 'yahoo', kind: 'yahoo', ...fromYahoo })) {
    trades.records = trades.records.filter((trade) => !fromYahoo.trades.includes(trade));
    movements.records = movements.records.filter((movement) => !fromYahoo.movements.includes(movement));
  }

  const names = Object.entries(choices.stocks).filter(([name]) => contents.source === 'broker' && contents.trades.some((trade) => trade.stock === name));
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

  const record = contents.cashDays ? cashRecord(result) : null;
  const cash = record && { ...record, balance: Math.round(record.balance * 100) / 100 };
  if (cash && choices.withCash && cash.balance >= 0 && cash.balance !== latestCash(result)?.balance) {
    result = setCash(result, { id: `import:${now}`, balance: cash.balance, enteredAt: now, note: 'From your broker’s files' });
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
    unchanged: trades.unchanged + movements.unchanged,
    questions,
    problems,
    cash,
  };
}

type Ask = (question: ImportQuestion) => boolean;

interface Merged<T> {
  records: T[];
  added: T[];
  replaced: { saved: T; now: T }[];
  unchanged: number;
}

/**
 * A trade from the broker has the final word over one the user typed or read from a photo.
 * Its reference settles which is which. Without that, the stock, day, units and money do.
 */
function mergeTrades(saved: readonly Trade[], incoming: readonly Trade[], source: ImportContents['source'], ask: Ask): Merged<Trade> {
  const replacements = new Map<string, Trade>();
  const dropped = new Set<string>();
  const added: Trade[] = [];
  const unmatched: Trade[] = [];
  let unchanged = 0;

  const byKey = new Map<string, Trade>();
  for (const trade of saved) for (const key of keysOf(trade)) byKey.set(key, trade);

  for (const trade of incoming) {
    const match = keysOf(trade).map((key) => byKey.get(key)).find((found) => found !== undefined);
    if (!match) unmatched.push(trade);
    // Yahoo's copy of a trade never outranks what the broker's file has already settled.
    else if (hasSameValues(match, trade) || (source === 'yahoo' && match.reference !== null)) unchanged += 1;
    else if (match.source === 'typed' || ask({ id: `changed ${match.id}`, kind: 'changed-trade', saved: match, incoming: trade })) {
      replacements.set(match.id, { ...trade, id: match.id });
    } else unchanged += 1;
  }

  // Whatever has the broker's own reference is settled. The rest may be a file's trade in other words.
  const incomingKeys = new Set(incoming.flatMap(keysOf));
  const loose = saved.filter((trade) => trade.side !== 'opening' && !keysOf(trade).some((key) => incomingKeys.has(key))
    && (source === 'yahoo' || !(trade.source === 'file' && trade.reference !== null)));
  const taken = new Set<Trade>();
  const settle = (trade: Trade, match: Trade) => {
    taken.add(match);
    // The broker's record outranks Yahoo's, so Yahoo's copy of it is simply left out.
    if (source === 'broker') replacements.set(trade.id, { ...match, id: trade.id });
    else unchanged += 1;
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
    const counted = countedInOpening(opening, fresh);
    if (counted.length === 0) continue;
    if (ask({ id: `opening ${opening.id}`, kind: 'opening', saved: opening, incoming: counted })) dropped.add(opening.id);
    else fresh = fresh.filter((trade) => !counted.includes(trade));
  }
  added.push(...fresh);

  return {
    records: [...saved.filter((trade) => !dropped.has(trade.id)).map((trade) => replacements.get(trade.id) ?? trade), ...added],
    added,
    replaced: saved.flatMap((trade) => {
      const replacement = replacements.get(trade.id);
      return replacement ? [{ saved: trade, now: replacement }] : [];
    }),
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
  let unchanged = 0;

  for (const movement of incoming) {
    const match = saved.find((other) => other.id === movement.id || (hasReference(other, movement) && other.amount === movement.amount));
    if (!match) unmatched.push(movement);
    // A changed kind or note is the user's own label, so it stays.
    else if (match.amount === movement.amount && match.date === movement.date) unchanged += 1;
    else if (ask({ id: `changed ${match.id}`, kind: 'changed-movement', saved: match, incoming: movement })) replacements.set(match.id, { ...movement, id: match.id });
    else unchanged += 1;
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

  const added = unmatched.filter((movement) => !taken.has(movement));
  return {
    records: [...saved.map((movement) => replacements.get(movement.id) ?? movement), ...added],
    added,
    replaced: saved.flatMap((movement) => {
      const replacement = replacements.get(movement.id);
      return replacement ? [{ saved: movement, now: replacement }] : [];
    }),
    unchanged,
  };
}

/** Loaded from Yahoo, and not since matched to the broker's own record. */
function isYahoos({ source, reference }: Trade | Movement): boolean {
  return source === 'file' && reference === null;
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
  return a.reference !== null && a.reference === b.reference;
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

/** `31/01/2026`, as the broker's own page shows it. */
function showDate(date: string): string {
  return date.split('-').reverse().join('/');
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
