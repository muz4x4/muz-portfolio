import { CURRENCIES, HOME_CURRENCY, isIsoDate, type CurrencyCode, type IsoDate, type MovementKind } from '../domain';
import { readNumber } from './csv';
import type { DateSpan, FileFacts, FileMovement, FileTrade, ImportFile } from './importedRecords';

/** The three files the IG website offers under History. Each is known by its columns, because names can be changed. */
export const IG_TRADE_COLUMNS = ['TextDate', 'Time', 'Activity', 'Market', 'Direction', 'Quantity', 'Price', 'Currency', 'Consideration', 'Cost/Proceeds', 'Order ID'];
export const IG_CASH_COLUMNS = ['TextDate', 'Summary', 'MarketName', 'PL Amount', 'Reference', 'DateUtc', 'CurrencyIsoCode'];
export const IG_ACTIVITY_COLUMNS = ['TextEpic', 'ActivityHistoryId', 'MarketName'];

type Row = Record<string, string>;

/** A trade's reference, such as `DEMO1:1000001~1001`. Cash lines carry it inside their description. */
const TRADE_REFERENCE = /[A-Z0-9]+:\d+~\d+/;

/** One stock can be listed under several sessions. They are the same shares. */
export function tidyStockName(name: string): string {
  return name.replace(/\((?:24 Hours|All Sessions)\)/gi, '').replace(/\s+/g, ' ').trim();
}

/** What a payment or dividend was for, without the exchange rate at its end. */
export function tidyNote(description: string): string {
  return tidyStockName(description.replace(/\s*converted at [\d.]+\s*$/i, ''));
}

export function readIgTrades(rows: Row[]): ImportFile {
  const trades: FileTrade[] = [];
  const leftOut: string[] = [];
  for (const row of rows) {
    const result = readTrade(row);
    if (typeof result === 'string') leftOut.push(`${tidyStockName(row['Market'] ?? '')}, ${row['TextDate']}: ${result}`);
    else trades.push(result);
  }
  return { kind: 'broker-trades', trades, leftOut };
}

/** The trade, or the reason it can't be trusted. */
function readTrade(row: Row): FileTrade | string {
  const date = dayFirst(row['TextDate']);
  const units = Math.abs(readNumber(row['Quantity']) ?? 0);
  const price = readNumber(row['Price']);
  const consideration = Math.abs(readNumber(row['Consideration']) ?? 0);
  const total = readNumber(row['Cost/Proceeds']);
  const currency = CURRENCIES.find((known) => known === row['Currency']);
  const reference = row['Order ID'] ?? '';
  const side = row['Direction'] === 'BUY' ? 'buy' : row['Direction'] === 'SELL' ? 'sell' : null;

  if (row['Activity'] !== 'TRADE' || side === null) return 'not a buy or a sale';
  if (!currency) return `in ${row['Currency'] || 'an unknown currency'}, which this app can’t hold`;
  if (!date || units === 0 || price === null || reference === '') return 'part of it is missing';
  if (total === null) return 'no total in Australian dollars yet, so load it again once it has settled';
  if (total !== 0 && total < 0 !== (side === 'buy')) return 'its total goes the wrong way';
  const priceEach = priceThatFits(price, units, consideration);
  if (priceEach === null) return 'its units and price don’t multiply to its value';
  if (!isTotalLikely(Math.abs(total), consideration, currency, readNumber(row['Conversion rate']))) return 'its total doesn’t fit its exchange rate';

  const time = Date.parse(`${date}T${/^\d\d:\d\d:\d\d$/.test(row['Time'] ?? '') ? row['Time'] : '00:00:00'}Z`);
  return {
    id: `ig:${reference}`, stock: tidyStockName(row['Market'] ?? ''), side, units, priceEach, currency, totalHome: Math.abs(total), date, time, reference,
  };
}

/** IG gives US prices in cents. The value of the trade shows which it is, so nothing is taken on trust. */
function priceThatFits(price: number, units: number, value: number): number | null {
  const fits = (candidate: number) => Math.abs(candidate * units - value) <= 0.02 + value * 0.0005;
  // Not price * 0.01, which would leave a tail of stray decimals.
  return [price / 100, price].find(fits) ?? null;
}

/** Fees make the total differ a little from the value at the exchange rate, and so does a rounded price. */
export function isTotalLikely(total: number, value: number, currency: CurrencyCode, rate: number | null, rounding = 0): boolean {
  const known = currency === HOME_CURRENCY ? 1 : rate;
  return known === null || known === 0 || Math.abs(total - value * known) <= 30 + (value * 0.02 + rounding) * known;
}

const KINDS: Record<string, MovementKind> = { 'Cash In': 'money-in', 'Cash Out': 'money-out', Dividend: 'dividend' };

export function readIgCash(rows: Row[], file: FileFacts): ImportFile {
  const movements: FileMovement[] = [];
  const tradeCash = new Map<string, number>();
  const leftOut: string[] = [];
  for (const row of rows) {
    const { Summary: summary = '', MarketName: description = '', Reference: reference = '' } = row;
    const date = dayFirst(row['TextDate']);
    const amount = readNumber(row['PL Amount']);
    if (!date || amount === null || reference === '') {
      leftOut.push(`${tidyStockName(description)}, ${row['TextDate']}: part of it is missing`);
      continue;
    }
    if (row['CurrencyIsoCode'] !== HOME_CURRENCY) {
      leftOut.push(`${tidyStockName(description)}, ${row['TextDate']}: not in Australian dollars`);
      continue;
    }
    // A dividend on no shares, for example.
    if (amount === 0) continue;
    // A trade's own fees name the trade too, and its total in the other file already counts them.
    const trade = TRADE_REFERENCE.exec(description)?.[0];
    if (trade ?? summary === 'Client Consideration') {
      const key = trade ?? reference;
      tradeCash.set(key, (tradeCash.get(key) ?? 0) + amount);
      continue;
    }
    const time = Date.parse(`${row['DateUtc']}Z`);
    movements.push({
      id: `ig:${reference}:${amount}`,
      kind: KINDS[summary] ?? 'other',
      amount, date, reference,
      time: Number.isNaN(time) ? Date.parse(`${date}T00:00:00Z`) : time,
      note: tidyNote(description) || summary,
    });
  }
  return { kind: 'broker-cash', movements, tradeCash, leftOut, covers: daysCovered(rows, file) };
}

/**
 * IG puts the dates chosen in the file's name. Without them, the day the file was saved is the best
 * guess at how far it goes, since a quiet week adds no lines. It never stops before its newest line.
 */
function daysCovered(rows: Row[], { name, savedOn, today }: FileFacts): DateSpan {
  const dates = rows.flatMap((row) => dayFirst(row['TextDate']) ?? []).sort();
  const oldest = dates[0] ?? today;
  const newest = dates.at(-1) ?? oldest;
  const [from, to] = [...name.matchAll(/\d\d-\d\d-\d{4}/g)].map(([text]) => dayFirst(text));
  const end = to ?? savedOn ?? newest;
  return { from: from && to && from < oldest ? from : oldest, to: end < newest ? newest : end > today ? today : end };
}

/** Finished trades are all in the trade file. This one adds only a code for each stock, which is usually its ticker. */
export function readIgActivity(rows: Row[]): ImportFile {
  const tickers = new Map<string, string>();
  for (const row of rows) {
    const ticker = /^\w+\.D\.([A-Z]+?)(?:US)?\.CASH\.IP$/.exec(row['TextEpic'] ?? '')?.[1];
    if (ticker) tickers.set(tidyStockName(row['MarketName'] ?? ''), ticker);
  }
  return { kind: 'broker-activity', tickers };
}

/** `31-01-2026` or `31/01/26`. */
function dayFirst(text = ''): IsoDate | null {
  const [, day, month, year = ''] = /^(\d\d)[-/](\d\d)[-/](\d{4}|\d\d)$/.exec(text) ?? [];
  const date = `${year.length === 2 ? '20' : ''}${year}-${month}-${day}`;
  return isIsoDate(date) ? date : null;
}
