import type { CurrencyCode, IsoDate, MovementKind, Timestamp } from '../domain';

/** A trade as a file gives it, before anyone has said which stock its name stands for. */
export interface FileTrade {
  /** The same each time this trade is loaded, so it is never added twice. */
  id: string;
  /** The broker's name for the stock, or the ticker where the file gives one. */
  stock: string;
  side: 'buy' | 'sell' | 'opening';
  units: number;
  priceEach: number;
  currency: CurrencyCode;
  /** Null where the file doesn't say, so it must be worked out from that day's exchange rate. */
  totalHome: number | null;
  date: IsoDate;
  /** When it happened, as well as the file can tell. */
  time: Timestamp;
  reference: string | null;
}

export interface FileMovement {
  id: string;
  kind: MovementKind;
  amount: number;
  date: IsoDate;
  time: Timestamp;
  note: string;
  reference: string | null;
}

/** The days a file covers, whether or not anything happened on them. */
export interface DateSpan {
  from: IsoDate;
  to: IsoDate;
}

/** What is known about a file besides its contents. */
export interface FileFacts {
  name: string;
  /** The day it was saved on this device, where the browser says. */
  savedOn: IsoDate | null;
  today: IsoDate;
}

/** One of the statements a broker emails after each trading day. */
export interface StatementFile {
  kind: 'broker-statement';
  /** Whose it is, as printed, or only a fingerprint of that once it has been through the inbox. */
  account: string;
  printedAt: Timestamp;
  /** The day printed on it, on the broker's own calendar. */
  printedOn: IsoDate;
  /** Cash brought forward, and at the end. One statement's end is the next one's start. */
  opening: number;
  closing: number;
  trades: FileTrade[];
  movements: FileMovement[];
}

/** What one file held. */
export type ImportFile =
  | { kind: 'broker-trades'; trades: FileTrade[]; leftOut: string[] }
  /** `tradeCash` is what each trade did to cash, by the trade's reference. */
  | { kind: 'broker-cash'; movements: FileMovement[]; tradeCash: Map<string, number>; leftOut: string[]; covers: DateSpan }
  | StatementFile
  /** One trade from a screenshot, once the user has approved it. */
  | { kind: 'broker-slip'; trade: FileTrade }
  /** Only worth its hints about tickers. */
  | { kind: 'broker-activity'; tickers: Map<string, string> }
  | { kind: 'yahoo'; trades: FileTrade[]; movements: FileMovement[]; watched: string[]; leftOut: string[] };

/** A file that can't be used, with a reason the user can act on. */
export class ImportError extends Error {
  override name = 'ImportError';
}
