import { HOME_CURRENCY, localDate, type Portfolio } from '../domain';
import {
  accountFingerprint, addHomeTotals, combineFiles, ImportError, isPicture, listStocks, openImportFile, readSlips,
  type FileTrade, type ImportContents, type ImportFile, type SlipPicture, type StockName,
} from '../imports';
import type { MarketData } from './marketData';

export interface OpenedFiles {
  contents: ImportContents;
  stocks: StockName[];
}

/** Asked once for each account, because one person can have statements from several, or for someone else. */
export interface AccountQuestion {
  /** The name, address and account number, as the statement prints them. Never saved. */
  account: string;
  statements: number;
  /** Statements from a different account have been loaded before. */
  isAnother: boolean;
}

export interface KnownAccounts {
  /** Fingerprints of the accounts already agreed to. */
  accepted: readonly string[];
  /** Asks the user, and remembers a yes. */
  confirm(question: AccountQuestion, fingerprint: string): Promise<boolean>;
}

/** What only the user can settle while files are being opened. */
export interface FileQuestions extends KnownAccounts {
  /** Shows each screenshot beside what was read from it, and gives the trades the user approves. Null if they cancel. */
  checkSlips(pictures: readonly SlipPicture[]): Promise<FileTrade[] | null>;
}

/** How a long read is going. Screenshots take a few seconds each. */
export type OnRead = (picture: number, of: number) => void;

/**
 * Reads a broker's files on this device. Reading sends nothing anywhere, though Yahoo's trades need past
 * exchange rates, which are downloaded for the currency as a whole. Throws an ImportError the user can act on,
 * and gives null if they change their mind.
 */
export async function openFiles(files: readonly File[], portfolio: Portfolio, rates: MarketData['rates'], questions: FileQuestions, onRead: OnRead = () => undefined): Promise<OpenedFiles | null> {
  const today = localDate(Date.now());
  const opened: ImportFile[] = [];
  const pictures: File[] = [];
  for (const file of files) {
    if (isPicture(new Uint8Array(await file.slice(0, 16).arrayBuffer()))) pictures.push(file);
    else opened.push(await openImportFile(file, today));
  }
  if (pictures.length > 0) {
    const found = await readSlips(pictures, (number) => onRead(number, pictures.length));
    const [first] = found;
    if (opened.length === 0 && first && found.every((picture) => 'problem' in picture)) {
      throw new ImportError(`${found.length === 1 ? 'That screenshot' : 'None of those screenshots'} can’t be used. ${'problem' in first ? first.problem : ''}`);
    }
    const trades = await questions.checkSlips(found);
    if (!trades) return null;
    opened.push(...trades.map((trade) => ({ kind: 'broker-slip' as const, trade })));
    if (opened.length === 0) throw new ImportError('Nothing was loaded, because you left every trade out.');
  }
  const refused = await refusedAccounts(opened, questions);
  const read = opened.filter((file) => file.kind !== 'broker-statement' || !refused.has(file.account));
  if (read.length === 0 && opened.length > 0) throw new ImportError('Nothing was loaded, because you said those statements aren’t for this portfolio.');

  const combined = combineFiles(read, portfolio);
  const notUsed = opened.length - read.length;
  if (notUsed > 0) combined.warnings.push(`${notUsed} ${notUsed === 1 ? 'statement was' : 'statements were'} left out, because you said the account isn’t for this portfolio.`);
  // A quiet day's statement holds nothing, and still says how much cash there is.
  const hasStatement = combined.statements !== null;
  if (!hasStatement && combined.trades.length + combined.movements.length + combined.slips.length === 0) {
    throw new ImportError(combined.leftOut[0] ? `Nothing could be used. The first problem: ${combined.leftOut[0]}.` : 'There are no trades or payments in there. Choose the Transactions and Trade history files.');
  }
  const withoutTotals = combined.trades.filter((trade) => trade.totalHome === null).map((trade) => trade.currency);
  const missing = [...new Set(withoutTotals)].filter((currency) => currency !== HOME_CURRENCY);
  if (missing.length > 0) await rates.refresh(missing);

  const contents = addHomeTotals(combined, rates.rateOn);
  if (!hasStatement && contents.trades.length + contents.movements.length + contents.slips.length === 0) {
    throw new ImportError('These need past exchange rates, which couldn’t be downloaded. Try again when you’re online.');
  }
  return { contents, stocks: listStocks([...contents.trades, ...(contents.statements?.trades ?? []), ...contents.slips], portfolio, { codes: contents.tickerCodes, yahooTrades: contents.yahooHints }) };
}

/** Asks about each new account in turn, and gives those the user doesn't want. */
async function refusedAccounts(files: readonly ImportFile[], { accepted, confirm }: KnownAccounts): Promise<Set<string>> {
  const statements = new Map<string, number>();
  for (const file of files) if (file.kind === 'broker-statement') statements.set(file.account, (statements.get(file.account) ?? 0) + 1);

  const refused = new Set<string>();
  const known = new Set(accepted);
  for (const [account, count] of statements) {
    const fingerprint = await accountFingerprint(account);
    if (known.has(fingerprint)) continue;
    if (await confirm({ account, statements: count, isAnother: known.size > 0 }, fingerprint)) known.add(fingerprint);
    else refused.add(account);
  }
  return refused;
}
