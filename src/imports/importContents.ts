import { addDays, isDealCode, isDealCodeOf, type Portfolio } from '../domain';
import type { DateSpan, FileMovement, FileTrade, ImportFile } from './importedRecords';
import { combineStatements, showDate, type StatementContents } from './statements';

/** Everything in the files chosen together, with anything repeated between them taken once. */
export interface ImportContents {
  source: 'broker' | 'yahoo';
  trades: FileTrade[];
  movements: FileMovement[];
  watched: string[];
  tickerCodes: Map<string, string>;
  /** Daily statements, kept apart because the other files outrank them. Null without one. */
  statements: StatementContents | null;
  /** From screenshots, kept apart because every other record of a trade outranks them. */
  slips: FileTrade[];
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
  const slips = unique(files.flatMap((file) => (file.kind === 'broker-slip' ? [file.trade] : [])));
  const { statements, warnings } = combineStatements(files.flatMap((file) => (file.kind === 'broker-statement' ? [file] : [])));
  const isBroker = trades.length > 0 || cashFiles.length > 0 || yahoo.length === 0;
  const used = isBroker ? files.filter((file) => file.kind !== 'yahoo') : files;
  const uniqueTrades = unique(isBroker ? trades : yahoo.flatMap((file) => file.trades));

  const cashDays = joinSpans(cashFiles.map((file) => file.covers));
  const tradeCash = new Map(cashFiles.flatMap((file) => [...file.tradeCash]));
  const known = new Map([...portfolio.trades.map((trade) => [trade.reference, trade.totalHome] as const),
    ...[...slips, ...uniqueTrades].map((trade) => [trade.reference, trade.totalHome ?? 0] as const)]);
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
    slips,
    movements: unique(isBroker ? cashFiles.flatMap((file) => file.movements) : yahoo.flatMap((file) => file.movements)),
    watched: isBroker ? [] : [...new Set(yahoo.flatMap((file) => file.watched))],
    tickerCodes: new Map(files.flatMap((file) => (file.kind === 'broker-activity' ? [...file.tickers] : []))),
    yahooHints: yahoo.flatMap((file) => file.trades),
    leftOut: used.flatMap((file) => ('leftOut' in file ? file.leftOut : [])),
    warnings,
    cashDays,
  };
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
