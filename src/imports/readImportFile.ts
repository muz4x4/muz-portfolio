import { localDate, type IsoDate } from '../domain';
import { readCsv } from './csv';
import { IG_ACTIVITY_COLUMNS, IG_CASH_COLUMNS, IG_TRADE_COLUMNS, readIgActivity, readIgCash, readIgTrades } from './igFiles';
import { readIgStatement } from './igStatement';
import { ImportError, type FileFacts, type ImportFile } from './importedRecords';
import { isPdf, readPdfText } from './pdfText';
import { readYahoo, YAHOO_COLUMNS } from './yahooFile';

type Reader = (rows: Record<string, string>[], file: FileFacts) => ImportFile;

/** To support another broker, add its columns and a reader here. Nothing else needs to know. */
const FORMATS: { columns: string[]; read: Reader }[] = [
  { columns: IG_TRADE_COLUMNS, read: readIgTrades },
  { columns: IG_CASH_COLUMNS, read: readIgCash },
  { columns: IG_ACTIVITY_COLUMNS, read: readIgActivity },
  { columns: YAHOO_COLUMNS, read: readYahoo },
];

/** Reads any file the app knows, telling a statement from a table by what is inside it. */
export async function openImportFile(file: File, today: IsoDate): Promise<ImportFile> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (isPdf(bytes)) return readIgStatement(await readPdfText(bytes, file.name), file.name);
  return readImportFile(new TextDecoder().decode(bytes), { name: file.name, savedOn: file.lastModified ? localDate(file.lastModified) : null, today });
}

export function readImportFile(text: string, file: FileFacts): ImportFile {
  const { name } = file;
  const { columns, rows } = readCsv(text);
  const format = FORMATS.find((candidate) => candidate.columns.every((column) => columns.includes(column)));
  if (!format) {
    throw new ImportError(`${name} isn’t a file this app knows. It reads IG’s history files and Yahoo’s portfolio file, all ending in .csv, IG’s daily statements, ending in .pdf, and screenshots of IG trades.`);
  }
  return format.read(rows, file);
}
