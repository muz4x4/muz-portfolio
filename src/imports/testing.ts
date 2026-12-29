import type { PlacedText } from './pdfText';

/** Made-up files in the shape each site really gives. */

const IG_TRADES = 'TextDate,Time,Activity,Market,Direction,Quantity,Price,Currency,Consideration,Commission,Charges,Cost/Proceeds,Conversion rate,Order type,Venue ID,Settled?,Settlement date,Order ID';
const IG_CASH = 'TextDate,Summary,MarketName,Period,ProfitAndLoss,Transaction type,Reference,Open level,Close level,Size,Currency,PL Amount,Cash transaction,DateUtc,OpenDateUtc,CurrencyIsoCode';
const IG_ACTIVITY = 'TextEpic,DealId,ActivityHistoryId,Date,Time,ActivityType,MarketName,Period,Result,Channel,Currency,Size,Level,Stop,StopType,Limit,ActionStatus,Order Stop Level';
const YAHOO = 'Symbol,Current Price,Date,Time,Change,Open,High,Low,Volume,Trade Date,Purchase Price,Quantity,Commission,High Limit,Low Limit,Comment,Transaction Type';

const file = (head: string, lines: string[]) => `\uFEFF${[head, ...lines].join('\r\n')}\r\n`;

export interface MadeUpTrade {
  day?: string;
  name?: string;
  side?: 'BUY' | 'SELL';
  units?: number;
  /** In US cents, as IG writes it. */
  cents?: number;
  /** In A$, always above zero. */
  total?: number;
  order?: number;
}

export const orderId = (order: number) => `DEMO1:${1_000_000 + order}~${1000 + order}`;

/** 100 units at US$10, for A$1,500, unless told otherwise. */
export function igTrade({ day = '05-01-2026', name = 'Demo Company One (24 Hours)', side = 'BUY', units = 100, cents = 1000, total = 1500, order = 1 }: MadeUpTrade = {}): string {
  const sign = side === 'BUY' ? -1 : 1;
  const value = (units * cents) / 100;
  return [day, `15:30:0${order % 10}`, 'TRADE', name, side, -sign * units, cents, 'USD', sign * value, 0, 0, sign * total, total / value, 'LIMIT', 'XLON', 'Y', '06-01-2026', orderId(order)].join(',');
}

export function igCash(day: string, summary: string, description: string, amount: string, reference: string): string {
  return `${day},${summary},"${description}",-,"A$${amount}",${amount.startsWith('-') ? 'WITH' : 'DEPO'},${reference},-,0,-,A$,"${amount}",false,2026-01-05T01:00:00,2026-01-05T01:00:00,AUD`;
}

export const igTradesFile = (...trades: MadeUpTrade[]) => file(IG_TRADES, trades.map(igTrade));
export const rawIgTradesFile = (...lines: string[]) => file(IG_TRADES, lines);
export const igCashFile = (...lines: string[]) => file(IG_CASH, lines);
export const igActivityFile = (epic: string, name: string) => file(IG_ACTIVITY, [`${epic},DEAL1,1,05/01/26,02:30,Order,${name},-,Position opened: DEMO,Web,$,+100,10,-,-,-,ACCEPT,-`]);

export const yahooLot = (symbol: string, date: string, price: number | '', units: number | '', type = 'BUY') =>
  `${symbol},10,2026/01/31,12:00 EST,0,10,10,10,1000,${date},${price},${units},,,,,${type}`;
export const yahooFile = (...lines: string[]) => file(YAHOO, lines);

/** One line of a made-up daily statement. An empty cell is one the statement leaves out. */
export interface StatementLine {
  day?: string;
  time?: string;
  code?: string;
  /** One entry for each line it wraps over. */
  details?: string[];
  isin?: string;
  type?: string;
  currency?: string;
  units?: string;
  price?: string;
  fees?: string;
  /** The same as the fees when left out. */
  gst?: string;
  rate?: string;
  amount: string;
  /** Worked out from the line before when left out. */
  balance?: string;
}

export interface MadeUpStatement {
  holder?: string;
  printed?: string;
  time?: string;
  opening?: number;
  closing?: number;
  lines?: StatementLine[];
  /** The first line that goes on a third page. */
  breakBefore?: number;
}

export const boughtLine = (extra: Partial<StatementLine> = {}): StatementLine => ({
  day: '06Jan26', time: '02:30:01', code: '0001~1001', details: ['Demo Company One (24', 'Hours)'], isin: 'US0000000001', type: 'Bought', currency: 'USD',
  units: '100', price: '10.00', fees: '0.00', rate: '1.5000', amount: '-1,500.00', ...extra,
});
export const soldLine = (extra: Partial<StatementLine> = {}): StatementLine => boughtLine({ code: '0002~1002', type: 'Sold', units: '-100', fees: '-0.03', gst: '', amount: '1,499.97', ...extra });
export const dividendLine = (extra: Partial<StatementLine> = {}): StatementLine => ({
  day: '07Jan26', time: '02:00:00', code: '210000001', details: ['Demo Company One (24', 'Hours) DIVIDEND', '100@0.1 converted at', '1.5'], type: 'Dividend', amount: '15.00', ...extra,
});
export const paymentLine = (extra: Partial<StatementLine> = {}): StatementLine => ({
  day: '08Jan26', time: '07:00:00', code: '210000002', details: ['EFT Payment Sent'], type: 'Cash Out', amount: '-2,000.00', ...extra,
});
export const depositLine = (extra: Partial<StatementLine> = {}): StatementLine => ({
  day: '08Jan26', time: '09:00:00', code: '610000003', details: ['Bank Deposit'], type: 'Cash In', amount: '500.00', ...extra,
});

const HEADINGS: [x: number, ...lines: string[]][] = [
  [30, 'Date', 'and', 'Time'], [80, '', 'Deal', 'Code'], [105, '', 'Details'], [172, '', 'Order Type'], [234, '', 'ISIN'], [271, '', 'Transaction', 'Type'], [315, '', 'Trd.', 'Curr.'],
  [337, '', 'Quantity'], [373, '', 'Dealing', 'price'], [410, 'Dealing', 'charges', '(A$)'], [443, '', 'GST', '(A$)'], [463, '', 'Conv.', 'Rate'], [495, 'Credit', '/ debit', '(A$)'], [532, '', 'Balance', '(A$)'],
];
const money = (amount: number) => amount.toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ',');

/** Every piece of text on a made-up statement, placed as the real ones are. */
export function statementPages({ holder = 'Demo Holder', printed = '9 January 2026', time = '05:00:00', opening = 10000, closing, lines = [], breakBefore }: MadeUpStatement = {}): PlacedText[][] {
  const width = (text: string) => text.length * 3.9;
  const left = (text: string, x: number, y: number): PlacedText => ({ text, x, y, width: width(text) });
  const right = (text: string, end: number, y: number): PlacedText => ({ text, x: end - width(text), y, width: width(text) });
  const heading = HEADINGS.flatMap(([x, ...words]) => words.flatMap((word, index) => (word ? [{ ...left(word, x, 686 - 11 * index), width: Math.min(width(word), 32) }] : [])));
  const pageTop = (number: number) => [left(time, 430, 751), left('|', 460, 752), left(`Page ${number}`, 540, 751)];

  const first = [left(holder, 30, 686), left('1 Demo Street', 30, 673), left('Account No. D****', 499, 642), left('ACCOUNT SUMMARY IN AUD', 30, 534), left('STATEMENT | CONTRACT NOTE |', 432, 686), left(printed, 493, 658), left(`Printed at ${time}`, 493, 620), left('Page 1', 540, 610)];
  let page = [...pageTop(2), left('AUD ACCOUNT ACTIVITY', 30, 703), ...heading, left('BALANCE', 105, 650.6), left('BROUGHT', 105, 640), left('FORWARD', 105, 629), right(money(opening), 565, 650)];
  const pages = [first, page];
  let y = 618;
  let balance = opening;
  for (const [index, line] of lines.entries()) {
    if (index === breakBefore) {
      page = pageTop(3);
      pages.push(page);
      y = 700;
    }
    balance += Number(line.amount.replaceAll(',', ''));
    const [detail = '', ...more] = line.details ?? [];
    const cells: [text: string | undefined, end: number][] = [[line.units, 365], [line.price, 405], [line.fees, 429], [line.gst ?? line.fees, 460], [line.rate, 485], [line.amount, 525], [line.balance ?? money(balance), 565]];
    page.push(
      left(line.day ?? '', 30, y - 1.6), left(line.time ?? '', 30, y - 12), left(`${line.code ?? ''} ${detail}`.trim(), 70, y),
      ...more.map((text, row) => left(text, 105, y - 10 - 11 * row)),
      left(line.currency ? 'Limit' : '', 183, y), left(line.isin ?? '', 216, y), left(line.type ?? '', 276, y), left(line.currency ?? '', 316, y),
      ...cells.map(([text = '', end]) => right(text, end, y)),
    );
    y -= 16 + 11 * Math.max(1, more.length);
  }
  page.push(left('Balance', 105, y), right(money(closing ?? balance), 565, y), left('This made-up statement ends with small print about balances.', 31, y - 180));
  return pages.map((items) => items.filter(({ text }) => text !== ''));
}

/** The smallest real PDF with this text on it, so the PDF library itself is tested without keeping a file. */
export function makePdf(pages: PlacedText[][]): string {
  const escape = (text: string) => text.replace(/[\\()]/g, '\\$&');
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, index) => `${4 + index * 2} 0 R`).join(' ')}] >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  for (const items of pages) {
    const drawing = items.map(({ text, x, y }) => `BT /F1 7 Tf 1 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)} Tm (${escape(text)}) Tj ET`).join('\n');
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${objects.length + 2} 0 R >>`);
    objects.push(`<< /Length ${drawing.length} >>\nstream\n${drawing}\nendstream`);
  }
  let text = '%PDF-1.4\n';
  const offsets = objects.map((body, index) => {
    const offset = text.length;
    text += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const table = text.length;
  text += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`;
  return `${text}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`;
}
