import type { IsoDate } from '../domain';
import { readCsv } from './csv';
import { IG_ACTIVITY_COLUMNS, IG_CASH_COLUMNS, IG_TRADE_COLUMNS, readIgActivity, readIgCash, readIgTrades } from './igFiles';
import { ImportError, type ImportFile } from './importedRecords';
import { readYahoo, YAHOO_COLUMNS } from './yahooFile';

type Reader = (rows: Record<string, string>[], today: IsoDate) => ImportFile;

/** To support another broker, add its columns and a reader here. Nothing else needs to know. */
const FORMATS: { columns: string[]; read: Reader }[] = [
  { columns: IG_TRADE_COLUMNS, read: readIgTrades },
  { columns: IG_CASH_COLUMNS, read: readIgCash },
  { columns: IG_ACTIVITY_COLUMNS, read: readIgActivity },
  { columns: YAHOO_COLUMNS, read: readYahoo },
];

export function readImportFile(name: string, text: string, today: IsoDate): ImportFile {
  const { columns, rows } = readCsv(text);
  const format = FORMATS.find((candidate) => candidate.columns.every((column) => columns.includes(column)));
  if (!format) {
    const isPdf = text.startsWith('%PDF') || /\.pdf$/i.test(name);
    throw new ImportError(isPdf
      ? `${name} is a PDF. Download the CSV instead.`
      : `${name} isn’t a file this app knows. It reads IG’s history files and Yahoo’s portfolio file, all ending in .csv.`);
  }
  return format.read(rows, today);
}
