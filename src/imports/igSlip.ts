import { isIsoDate, parseAmount, type TradeEntry, type TradeSide } from '../domain';
import { tidyStockName } from './igFiles';
import type { SlipFormat } from './slip';

/**
 * IG-style slips: the stock's name, then one label and value on each line (CLAUDE.md, section 4).
 *
 * A screenshot can be misread, so nothing is trusted on its own. The slip says most things twice, and
 * anything that doesn't agree becomes a doubt for the user to settle:
 * - units × price is the consideration
 * - the direction shows in the signs of the quantity, consideration and total
 * - settlement is a few days after the trade
 * The total in A$ appears once, so the check screen compares it with the exchange rate.
 */
const LABELS = {
  isin: /^[I1l|]S[I1l|]N\b/i,
  direction: /^Direction\b/i,
  quantity: /^Quantity\b/i,
  price: /^Price\b/i,
  consideration: /^Consideration\b/i,
  total: /^Total\s*Value\b/i,
  tradeDate: /^Trade\s*Date\b/i,
  settlementDate: /^Settlement\s*Date\b/i,
  reference: /^Reference\b/i,
};
type Label = keyof typeof LABELS;

/** Fewer labels than this, and it is some other picture. */
const LABELS_NEEDED = 5;
const CENTS = 100;
/** The slip rounds the consideration to a cent. */
const ROUNDING = 0.011;
const LONGEST_SETTLEMENT_DAYS = 10;
const REFERENCE = /^[A-Z0-9]+:\d+~\d+$/;

export const readIgSlip: SlipFormat = (lines) => {
  const found = findLabels(lines);
  if (found.size < LABELS_NEEDED) return null;
  const valueOf = (label: Label) => found.get(label)?.value ?? '';

  const consideration = readMoney(valueOf('consideration'));
  const total = readMoney(valueOf('total'));
  if ((consideration && consideration.currency !== 'USD') || (total && total.currency !== 'AUD')) {
    return { ok: false, problem: 'Only screenshots with a US$ price and an A$ total can be read so far. Type this trade in instead.' };
  }

  const quantity = readSigned(valueOf('quantity'));
  const cents = withPoint(valueOf('price'), quantity?.amount, consideration?.amount);
  const tradeDate = readDate(valueOf('tradeDate'));
  const reference = valueOf('reference').replace(/\s/g, '').toUpperCase();
  const direction = /\b(BUY|SELL)\b/i.exec(valueOf('direction'))?.[1]?.toLowerCase() as TradeSide | undefined;

  const entry: TradeEntry = {
    side: direction ?? 'buy',
    units: asText(quantity?.amount),
    priceEach: cents ? asText(Number((cents / CENTS).toPrecision(12))) : '',
    totalHome: asText(total?.amount),
    date: tradeDate ?? '',
    reference,
  };

  const doubts: string[] = [];
  const unread = [
    !entry.units && 'units', !entry.priceEach && 'price', !entry.totalHome && 'total', !entry.date && 'trade date', !reference && 'reference',
  ].filter(Boolean);
  if (unread.length > 0) doubts.push(`Couldn’t be read, so type it in: ${unread.join(', ')}.`);

  if (quantity && cents) {
    if (!consideration) doubts.push('The Consideration couldn’t be read. Check the units and price.');
    else if (Math.abs((quantity.amount * cents) / CENTS - consideration.amount) > ROUNDING) {
      doubts.push('The units and price don’t multiply to the Consideration on the screenshot. Check both.');
    }
  }

  const isSale = direction === 'sell';
  const isDirectionSure =
    direction !== undefined && (!quantity || quantity.isNegative === isSale) &&
    (!consideration || consideration.isNegative !== isSale) && (!total || total.isNegative !== isSale);
  if (!isDirectionSure) doubts.push('Check whether this is a buy or a sale.');

  const settlementDate = readDate(valueOf('settlementDate'));
  if (tradeDate && !(settlementDate && isSoonAfter(tradeDate, settlementDate))) {
    doubts.push('The trade date and settlement date don’t fit together. Check the trade date.');
  }
  if (reference && !REFERENCE.test(reference)) doubts.push('Check the reference.');

  const places = [...found.values()].map(({ line }) => line);
  const nameLine = findNameLine(lines, found.get('isin')?.line);
  return {
    ok: true,
    slip: {
      stock: tidyStockName(lines[nameLine ?? -1] ?? ''),
      entry,
      time: tradeDate === null ? null : readTime(tradeDate, valueOf('tradeDate')),
      doubts,
      lines: { first: nameLine ?? Math.min(...places), last: Math.max(...places) },
    },
  };
};

function findLabels(lines: readonly string[]): Map<Label, { value: string; line: number }> {
  const found = new Map<Label, { value: string; line: number }>();
  lines.forEach((text, line) => {
    for (const [label, pattern] of Object.entries(LABELS) as [Label, RegExp][]) {
      const match = pattern.exec(text.trim());
      if (match && !found.has(label)) found.set(label, { value: text.trim().slice(match[0].length).trim(), line });
    }
  });
  return found;
}

/** The name has no label. It is the line just above the ISIN. */
function findNameLine(lines: readonly string[], isinLine = 0): number | null {
  for (let line = isinLine - 1; line >= 0; line -= 1) {
    if (lines[line]?.trim()) return line;
  }
  return null;
}

interface Signed {
  amount: number;
  isNegative: boolean;
}

function readSigned(text: string): Signed | null {
  const [, minus, digits = ''] = /^([-−–—~])?\s*(.*)$/.exec(text.trim()) ?? [];
  const amount = parseAmount(digits);
  return amount ? { amount, isNegative: minus !== undefined } : null;
}

/**
 * An amount with its currency sign. Both decimals must be there, because a lost point makes it 100 times too big.
 * Null if the sign makes no sense, so the user is asked. A minus can be read as almost any mark, and the
 * direction is checked against it.
 */
function readMoney(text: string): (Signed & { currency: 'USD' | 'AUD' | 'other' }) | null {
  const [, marks = '', sign = '', digits = ''] = /^([^\p{L}\p{N}\p{Sc}§]*)(\D*?)\s*(\d[\d,\s]*\.\d{2})$/u.exec(text.trim()) ?? [];
  const amount = parseAmount(digits);
  // A dollar sign is often misread as an S, or as two marks, such as A%$.
  const currency = /^A[^\p{L}\p{N}£€¥]*[$S§]+$/u.test(sign) ? 'AUD' : /^(US)?[$S§]$/.test(sign) ? 'USD' : /^([A-Z]{1,2}\$|[£€¥]|[A-Z]{3})$/.test(sign) ? 'other' : null;
  return amount === null || currency === null ? null : { amount, isNegative: marks !== '', currency };
}

/** `31-01-2026`, with or without a time after it. */
function readDate(text: string): string | null {
  const [, day, month, year] = /^(\d{2})[-−–—.](\d{2})[-−–—.](\d{4})\b/.exec(text) ?? [];
  const date = `${year}-${month}-${day}`;
  return isIsoDate(date) ? date : null;
}

/** The slip's times are UTC, as in IG's Trade history. */
function readTime(date: string, text: string): number | null {
  const time = /\s(\d{2}:\d{2}:\d{2})$/.exec(text)?.[1];
  const moment = Date.parse(`${date}T${time}Z`);
  return Number.isNaN(moment) ? null : moment;
}

/**
 * A small decimal point is the mark most easily missed, which makes a price 10, 100 or 1,000 times too big.
 * The consideration says where it belongs, and only an exact fit counts.
 */
function withPoint(text: string, units = 0, consideration = 0): number | null {
  const cents = parseAmount(text);
  if (cents === null || text.includes('.')) return cents;
  const isFit = (price: number) => Math.abs((units * price) / CENTS - consideration) <= ROUNDING;
  return [1, 10, 100, 1000].map((times) => cents / times).find(isFit) ?? cents;
}

function isSoonAfter(tradeDate: string, settlementDate: string): boolean {
  const days = (Date.parse(settlementDate) - Date.parse(tradeDate)) / 86_400_000;
  return days >= 0 && days <= LONGEST_SETTLEMENT_DAYS;
}

function asText(amount: number | undefined): string {
  return amount ? String(amount) : '';
}
