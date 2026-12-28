import { isIsoDate, type CurrencyCode, type IsoDate } from '../domain';
import { readNumber } from './csv';
import type { FileMovement, FileTrade, ImportFile, FileFacts } from './importedRecords';

/** A portfolio downloaded from Yahoo Finance: one line for each buy or sale, and one for each stock only watched. */
export const YAHOO_COLUMNS = ['Symbol', 'Trade Date', 'Purchase Price', 'Quantity'];

const CASH = '$$CASH_TX';
/** Yahoo ends a foreign listing with its exchange. No ending means the US. */
const EXCHANGES: Record<string, CurrencyCode> = { AX: 'AUD', TO: 'CAD', V: 'CAD', CN: 'CAD', NE: 'CAD' };

/** `today` dates the lots that have no date of their own. */
export function readYahoo(rows: Record<string, string>[], { today }: FileFacts): ImportFile {
  const trades: FileTrade[] = [];
  const movements: FileMovement[] = [];
  const watched: string[] = [];
  const leftOut: string[] = [];
  const seen = new Map<string, number>();
  /** Two lines can be exactly alike and both be real, so each gets a number. */
  const idFor = (...parts: (string | number)[]) => {
    const key = `yahoo:${parts.join(':')}`;
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    return `${key}:${count}`;
  };

  // Newest first in the file. Turned round, so trades on one day keep their order.
  for (const [index, row] of [...rows].reverse().entries()) {
    const { Symbol: symbol = '' } = row;
    const quantity = readNumber(row['Quantity']);
    const typedDate = compactDate(row['Trade Date']);
    const isSale = /SELL/i.test(row['Transaction Type'] ?? '') || (quantity ?? 0) < 0;
    const date = typedDate ?? today;
    const time = Date.parse(`${date}T00:00:00Z`) + index;

    if (symbol === CASH) {
      const isOut = /WITHDRAW/i.test(row['Transaction Type'] ?? '') || (quantity ?? 0) < 0;
      const amount = Math.abs(quantity ?? 0) * (isOut ? -1 : 1);
      if (amount === 0 || !typedDate) leftOut.push('A cash line: part of it is missing');
      else movements.push({ id: idFor('cash', date, amount), kind: isOut ? 'money-out' : 'money-in', amount, date, time, note: 'From Yahoo', reference: null });
      continue;
    }
    if (!quantity) {
      if (symbol) watched.unshift(symbol);
      continue;
    }
    const priceEach = readNumber(row['Purchase Price']);
    const currency = currencyOf(symbol);
    const units = Math.abs(quantity);
    if (priceEach === null) leftOut.push(`${symbol}, ${row['Trade Date'] || 'no date'}: no price paid`);
    else if (!currency) leftOut.push(`${symbol}: on an exchange this app doesn’t know`);
    else if (isSale && !typedDate) leftOut.push(`${symbol}: a sale with no date`);
    else {
      const side = isSale ? 'sell' : typedDate ? 'buy' : 'opening';
      trades.push({
        id: idFor(symbol, typedDate ?? 'no date', side, units, priceEach),
        stock: symbol, side, units, priceEach, currency, totalHome: null, date, time, reference: null,
      });
    }
  }
  return { kind: 'yahoo', trades, movements, watched, leftOut };
}

/** Null for an exchange whose currency the app can't hold, and for coins, which Yahoo prices in US dollars. */
export function currencyOf(symbol: string): CurrencyCode | null {
  if (/=|-(?:USD|AUD)$/.test(symbol)) return null;
  const exchange = /\.([A-Z]+)$/.exec(symbol)?.[1];
  return exchange === undefined ? 'USD' : (EXCHANGES[exchange] ?? null);
}

/** `20260131`. */
function compactDate(text = ''): IsoDate | null {
  const date = text.replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3');
  return isIsoDate(date) ? date : null;
}
