import { CURRENCIES, isIsoDate, pad, type IsoDate, type MovementKind, type Timestamp, fromStatementNumber, isDealCode, isStatementNumber,
} from '../domain';
import { readNumber } from './csv';
import { isTotalLikely, tidyNote, tidyStockName } from './igFiles';
import { ImportError, type FileMovement, type FileTrade, type StatementFile } from './importedRecords';
import type { PlacedText } from './pdfText';

/**
 * Reads the statement IG emails after each trading day. A PDF holds only words and places, so the table is
 * rebuilt from where each word sits. Nothing is guessed: a line of an unknown kind, or sums that
 * don't work out to the cent, refuse the whole file.
 */
export function readIgStatement(pages: readonly PlacedText[][], name: string): StatementFile {
  const firstPage = (pages[0] ?? []).map(({ text }) => text).join(' ');
  const printed = readPrinted(firstPage);
  const account = readAccount(pages[0] ?? []);
  if (!pages.some((page) => page.some(({ text }) => text === ACTIVITY_TITLE)) || !printed) {
    throw new ImportError(`${name} isn’t one of IG’s daily statements, the only PDF this app reads. From IG’s History pages, download the CSV instead.`);
  }
  const rows = readRows(pages);
  const [first, last] = [rows?.at(0), rows?.at(-1)];
  const opening = readNumber(first?.balance);
  const closing = readNumber(last?.balance);
  if (!rows || !account || opening === null || closing === null || first?.details !== 'BALANCE BROUGHT FORWARD' || last?.details !== 'Balance') {
    throw new ImportError(`${name} is laid out in a way this app doesn’t know. ${NOT_USED}`);
  }

  const trades: FileTrade[] = [];
  const movements: FileMovement[] = [];
  let balance = opening;
  for (const row of rows.slice(1, -1)) {
    const record = readTrade(row) ?? readMovement(row);
    if (!record) throw new ImportError(`${name} has a line this app hasn’t learnt to read: “${row.type || row.details || 'no type'}”. ${NOT_USED}`);
    if ('units' in record) trades.push(record);
    else movements.push(record);
    balance += readNumber(row.amount) ?? 0;
    if (!isSameCents(balance, readNumber(row.balance))) throw sumsFail(name);
  }
  if (!isSameCents(balance, closing)) throw sumsFail(name);
  return { kind: 'broker-statement', account, ...printed, opening, closing, trades, movements };
}

/** The same each time, on any device. `units` are below zero for a sale. */
export function statementTradeId(code: string, date: IsoDate, units: number, totalHome: number): string {
  return `statement:${code}:${date}:${units}:${totalHome}`;
}

/** The same id as IG's Transactions file gives it, so either can come first. */
export function statementMovementId(number: string, amount: number): string {
  return `ig:${fromStatementNumber(number)}:${amount}`;
}

const NOT_USED = 'Nothing in it was used. Remove it here, then load IG’s Transactions and Trade history files for those days instead.';
const sumsFail = (name: string) => new ImportError(`The amounts in ${name} don’t add up to its closing cash. ${NOT_USED}`);

const ACTIVITY_TITLE = 'AUD ACCOUNT ACTIVITY';

/** Each column by its whole heading, which the page spreads over up to three lines. */
const COLUMNS = {
  when: 'Date and Time', code: 'Deal Code', details: 'Details', orderType: 'Order Type', isin: 'ISIN', type: 'Transaction Type', currency: 'Trd. Curr.',
  units: 'Quantity', price: 'Dealing price', charges: 'Dealing charges (A$)', gst: 'GST (A$)', rate: 'Conv. Rate', amount: 'Credit / debit (A$)', balance: 'Balance (A$)',
} as const;
type Column = keyof typeof COLUMNS;
type StatementRow = Record<Column, string>;

interface Heading {
  column: Column;
  left: number;
  right: number;
}

/** Text on one line can sit a little higher or lower from one column to the next. The next line is far lower. */
const SAME_LINE = 3;

/** The lines of the cash table, on however many pages. Null when it isn't laid out as expected. */
function readRows(pages: readonly PlacedText[][]): StatementRow[] | null {
  let headings: Heading[] | null = null;
  const rows: PlacedText[][] = [];
  for (const page of pages.map((items) => items.flatMap(splitNumbers))) {
    const title = page.find(({ text }) => text === ACTIVITY_TITLE);
    if (!title && !headings) continue;
    const starts = page.filter(({ text }) => text === 'BALANCE' || text === 'Balance').map(({ y }) => y);
    if (title) {
      const headerEnds = Math.max(...page.filter(({ text }) => text === 'BALANCE').map(({ y }) => y));
      headings = findHeadings(page.filter(({ y }) => y < title.y - SAME_LINE && y > headerEnds + SAME_LINE));
    }
    if (!headings || (title && starts.length === 0)) return null;
    // Every page starts with a line that ends in its number, and later pages have no title.
    const top = title ? Math.max(...starts) : Math.min(...page.filter(({ text }) => /^Page \d+$/.test(text)).map(({ y }) => y)) - 2 * SAME_LINE;
    const body = page.filter(({ y }) => y <= top + SAME_LINE);
    const known = headings;
    // Every line of the table has a balance, level with its first words.
    const lines = body.filter((item) => columnOf(item, known) === 'balance' && readNumber(item.text) !== null).map(({ y }) => y).sort((a, b) => b - a);
    for (const [index, y] of lines.entries()) {
      const next = lines[index + 1] ?? -Infinity;
      const isLast = body.some((item) => item.text === 'Balance' && Math.abs(item.y - y) <= SAME_LINE);
      rows.push(body.filter((item) => item.y <= y + SAME_LINE && item.y > (isLast ? y - SAME_LINE : next + SAME_LINE)));
      if (isLast) return isTableElsewhere(pages) ? null : rows.map((row) => readCells(row, known));
    }
  }
  return null;
}

/** Another currency's cash would be a table of its own, which has never been seen. */
function isTableElsewhere(pages: readonly PlacedText[][]): boolean {
  return pages.flat().filter(({ text }) => text.includes('ACCOUNT ACTIVITY')).length > 1;
}

/** Wide numbers can come so close to the next column that a PDF reader joins them. */
function splitNumbers(item: PlacedText): PlacedText[] {
  if (!/^[-\d.,]+(?: [-\d.,]+)+$/.test(item.text)) return [item];
  const each = item.width / item.text.length;
  return [...item.text.matchAll(/\S+/g)].map(({ 0: text, index }) => ({ text, x: item.x + index * each, y: item.y, width: text.length * each }));
}

/** Null unless every column is there, under exactly the heading expected. */
function findHeadings(items: readonly PlacedText[]): Heading[] | null {
  const stacks: { left: number; right: number; items: PlacedText[] }[] = [];
  for (const item of items) {
    const right = item.x + item.width;
    const stack = stacks.find((other) => item.x < other.right && right > other.left);
    if (stack) {
      stack.items.push(item);
      stack.left = Math.min(stack.left, item.x);
      stack.right = Math.max(stack.right, right);
    } else stacks.push({ left: item.x, right, items: [item] });
  }
  const headings = stacks.flatMap(({ left, right, items: words }) => {
    const heading = joinText(words);
    const column = (Object.keys(COLUMNS) as Column[]).find((key) => COLUMNS[key] === heading);
    return column ? [{ column, left, right }] : [];
  });
  return headings.length === Object.keys(COLUMNS).length && stacks.length === headings.length ? headings : null;
}

/** The heading it sits under. Numbers line up on the right and words on the left, so the overlap is what counts. */
function columnOf({ x, width }: PlacedText, headings: readonly Heading[]): Column {
  const overlap = ({ left, right }: Heading) => Math.min(right, x + width) - Math.max(left, x);
  return headings.reduce((best, heading) => (overlap(heading) > overlap(best) ? heading : best)).column;
}

function readCells(items: readonly PlacedText[], headings: readonly Heading[]): StatementRow {
  const cells = Object.fromEntries(Object.keys(COLUMNS).map((column) => [column, [] as PlacedText[]])) as Record<Column, PlacedText[]>;
  const firstDetail = headings.find(({ column }) => column === 'details')?.left ?? 0;
  for (const item of items) {
    // The code and the details sit so close that a PDF reader joins them.
    const [, code, rest = ''] = item.x < firstDetail - SAME_LINE ? (/^(\d[\d~]*)(?:\s+(.*))?$/.exec(item.text) ?? []) : [];
    if (code === undefined) cells[columnOf(item, headings)].push(item);
    else {
      cells.code.push({ ...item, text: code });
      if (rest !== '') cells.details.push({ ...item, x: firstDetail, text: rest });
    }
  }
  return Object.fromEntries(Object.entries(cells).map(([column, texts]) => [column, joinText(texts)])) as StatementRow;
}

function joinText(items: readonly PlacedText[]): string {
  return [...items].sort((a, b) => b.y - a.y || a.x - b.x).map(({ text }) => text).join(' ').replace(/\s+/g, ' ').trim();
}

/** What each kind of trade does to units and to cash. A sale's units are printed below zero. */
const TRADE_TYPES: Record<string, { side: 'buy' | 'sell'; sign: number }> = { Bought: { side: 'buy', sign: 1 }, Sold: { side: 'sell', sign: -1 } };

/** The amount is what the trade did to cash, charges included. The running balance proves it. */
function readTrade({ when, code, details, type, isin, currency: code3, units: quantity, price, charges, gst, rate, amount }: StatementRow): FileTrade | null {
  const moment = readWhen(when);
  const known = TRADE_TYPES[type];
  const units = readNumber(quantity);
  const priceEach = readNumber(price);
  const total = readNumber(amount);
  // Either can be blank. The running balance is what proves the amount.
  const hasFees = [charges, gst].every((fee) => fee === '' || readNumber(fee) !== null);
  const currency = CURRENCIES.find((each) => each === code3);
  const stock = tidyStockName(details);
  if (!known || !moment || !isDealCode(code) || !stock || !isin || !currency) return null;
  if (units === null || Math.sign(units) !== known.sign || priceEach === null || priceEach <= 0 || total === null || Math.sign(total) !== -known.sign || !hasFees) return null;
  // The rate is missing on some lines, and the price is rounded to the cent.
  const conversion = rate === '' ? null : readNumber(rate);
  if (rate !== '' && !conversion) return null;
  const [count, totalHome] = [Math.abs(units), Math.abs(total)];
  if (!isTotalLikely(totalHome, count * priceEach, currency, conversion, count * 0.005)) return null;
  // Trade history gives each trade's date in UTC, so this one must agree.
  const date = new Date(moment.time).toISOString().slice(0, 10);
  return {
    id: statementTradeId(code, date, units, totalHome), stock, side: known.side, units: count, priceEach, currency, totalHome, date, time: moment.time, reference: code,
  };
}

const MOVEMENT_TYPES: Record<string, { kind: MovementKind; sign: number }> = {
  Dividend: { kind: 'dividend', sign: 1 },
  'Cash Out': { kind: 'money-out', sign: -1 },
  'Cash In': { kind: 'money-in', sign: 1 },
};

function readMovement({ when, code, details, type, amount: money, ...others }: StatementRow): FileMovement | null {
  const moment = readWhen(when);
  const amount = readNumber(money);
  const known = MOVEMENT_TYPES[type];
  const { orderType, isin, currency, units, price, charges, gst, rate } = others;
  if (!moment || !known || amount === null || Math.sign(amount) !== known.sign || !isStatementNumber(code)) return null;
  if ([orderType, isin, currency, units, price, charges, gst, rate].some((cell) => cell !== '')) return null;
  return {
    id: statementMovementId(code, amount), kind: known.kind, amount, date: moment.date, time: moment.time, note: tidyNote(details) || type, reference: code,
  };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function readPrinted(page: string): { printedAt: Timestamp; printedOn: IsoDate } | null {
  const time = /Printed at (\d\d:\d\d:\d\d)/.exec(page)?.[1];
  const [, day = '', month = '', year = ''] = new RegExp(`\\b(\\d{1,2}) (${MONTHS.join('|')}) (\\d{4})\\b`).exec(page) ?? [];
  const moment = time ? sydneyMoment(`${year}-${pad(MONTHS.indexOf(month) + 1)}-${day.padStart(2, '0')}`, time) : null;
  return moment && { printedAt: moment.time, printedOn: moment.date };
}

/** Whose statement it is: the name and address at the top left, and what the statement shows of the account number. */
function readAccount(page: readonly PlacedText[]): string | null {
  const summary = page.find(({ text }) => text.startsWith('ACCOUNT SUMMARY'));
  const number = page.map(({ text }) => /^Account No\. ?(\S+)$/.exec(text)?.[1]).find((found) => found !== undefined);
  if (!summary || !number) return null;
  const holder = joinText(page.filter(({ x, y }) => x < summary.x + summary.width && y > summary.y + SAME_LINE));
  return holder === '' ? null : `${holder}, account ${number}`;
}

/** `05Jan26 15:30:01`. */
function readWhen(text: string): { date: IsoDate; time: Timestamp } | null {
  const [, day, month = '', year, time] = /^(\d\d)([A-Z][a-z]{2})(\d\d) (\d\d:\d\d:\d\d)$/.exec(text) ?? [];
  if (time === undefined) return null;
  return sydneyMoment(`20${year}-${pad(MONTHS.findIndex((name) => name.startsWith(month)) + 1)}-${day}`, time);
}

const SYDNEY = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Australia/Sydney', dateStyle: 'short', timeStyle: 'medium' });
const HOUR = 3_600_000;

/** Statements give Sydney time, an hour further ahead in summer. Null for a time that never was. */
function sydneyMoment(date: IsoDate, clock: string): { date: IsoDate; time: Timestamp } | null {
  if (!isIsoDate(date)) return null;
  const asIfUtc = Date.parse(`${date}T${clock}Z`);
  const time = [11, 10].map((ahead) => asIfUtc - ahead * HOUR).find((candidate) => !Number.isNaN(candidate) && SYDNEY.format(candidate) === `${date} ${clock}`);
  return time === undefined ? null : { date, time };
}

function isSameCents(a: number, b: number | null): boolean {
  return b !== null && Math.round(a * 100) === Math.round(b * 100);
}
