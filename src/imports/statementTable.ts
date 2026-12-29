import { readNumber } from './csv';
import type { PlacedText } from './pdfText';

export const ACTIVITY_TITLE = 'AUD ACCOUNT ACTIVITY';

/** Each column by its whole heading, which the page spreads over up to three lines. */
const COLUMNS = {
  when: 'Date and Time', code: 'Deal Code', details: 'Details', orderType: 'Order Type', isin: 'ISIN', type: 'Transaction Type', currency: 'Trd. Curr.',
  units: 'Quantity', price: 'Dealing price', charges: 'Dealing charges (A$)', gst: 'GST (A$)', rate: 'Conv. Rate', amount: 'Credit / debit (A$)', balance: 'Balance (A$)',
} as const;
type Column = keyof typeof COLUMNS;
export type StatementRow = Record<Column, string>;

interface Heading {
  column: Column;
  left: number;
  right: number;
}

/** Text on one line can sit a little higher or lower from one column to the next. The next line is far lower. */
export const SAME_LINE = 3;

/** The lines of the cash table, on however many pages. Null when it isn't laid out as expected. */
export function readRows(pages: readonly PlacedText[][]): StatementRow[] | null {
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

export function joinText(items: readonly PlacedText[]): string {
  return [...items].sort((a, b) => b.y - a.y || a.x - b.x).map(({ text }) => text).join(' ').replace(/\s+/g, ' ').trim();
}
