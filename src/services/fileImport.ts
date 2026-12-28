import { HOME_CURRENCY, localDate, type Portfolio } from '../domain';
import { addHomeTotals, combineFiles, ImportError, listStocks, openImportFile, type ImportContents, type ImportFile, type StockName } from '../imports';
import type { MarketData } from './marketData';

export interface OpenedFiles {
  contents: ImportContents;
  stocks: StockName[];
}

/**
 * Reads a broker's files on this device. Reading sends nothing anywhere, though Yahoo's trades need past
 * exchange rates, which are downloaded for the currency as a whole. Throws an ImportError the user can act on.
 */
export async function openFiles(files: readonly File[], portfolio: Portfolio, rates: MarketData['rates']): Promise<OpenedFiles> {
  const today = localDate(Date.now());
  const read: ImportFile[] = [];
  for (const file of files) read.push(await openImportFile(file, today));

  const combined = combineFiles(read, portfolio);
  // A quiet day's statement holds nothing, and still says how much cash there is.
  const hasStatement = combined.statements !== null;
  if (!hasStatement && combined.trades.length + combined.movements.length === 0) {
    throw new ImportError(combined.leftOut[0] ? `Nothing could be used. The first problem: ${combined.leftOut[0]}.` : 'There are no trades or payments in there. Choose the Transactions and Trade history files.');
  }
  const withoutTotals = combined.trades.filter((trade) => trade.totalHome === null).map((trade) => trade.currency);
  const missing = [...new Set(withoutTotals)].filter((currency) => currency !== HOME_CURRENCY);
  if (missing.length > 0) await rates.refresh(missing);

  const contents = addHomeTotals(combined, rates.rateOn);
  if (!hasStatement && contents.trades.length + contents.movements.length === 0) {
    throw new ImportError('These need past exchange rates, which couldn’t be downloaded. Try again when you’re online.');
  }
  return { contents, stocks: listStocks([...contents.trades, ...(contents.statements?.trades ?? [])], portfolio, { codes: contents.tickerCodes, yahooTrades: contents.yahooHints }) };
}
