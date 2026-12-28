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
