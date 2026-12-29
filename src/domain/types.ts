/** The words used for every idea in the app. See docs/glossary.md. */

/** A calendar date with no time, such as `2026-01-31`. Sorts correctly as text. */
export type IsoDate = string;

/** A moment in time, in milliseconds since 1970. */
export type Timestamp = number;

export type CurrencyCode = 'AUD' | 'USD' | 'CAD';

export type InstrumentKind = 'stock' | 'crypto' | 'currency';

/** Something with a price: a stock, a coin or an exchange rate. */
export interface Instrument {
  /** Unique, and made from the kind and symbol, such as `stock:DEMO1`. */
  id: string;
  kind: InstrumentKind;
  symbol: string;
  name: string;
  /** The currency the price is quoted in. */
  currency: CurrencyCode;
  /** `typed` means no feed covers it, so the user enters the price by hand. */
  priceSource: 'feed' | 'typed';
}

/**
 * `opening` is a position the user already held when they started using the app.
 * Its date is the day it was entered, not the day it was bought.
 */
export type TradeSide = 'opening' | 'buy' | 'sell';

/** Where a record came from. A broker's file has the final word over what was typed. */
export type EntrySource = 'typed' | 'file';

export interface Trade {
  id: string;
  instrumentId: string;
  side: TradeSide;
  /** Always positive, also for a sale. */
  units: number;
  /** Price of one unit in the instrument's own currency. Unknown for some opening positions. */
  priceEach: number | null;
  /** What was paid or received in the home currency. Always positive. */
  totalHome: number;
  date: IsoDate;
  /** The broker's reference. Stops the same trade being added twice. */
  reference: string | null;
  source: EntrySource;
  /** Also decides the order of trades on one day. For a trade from a file, it is when the trade happened. */
  enteredAt: Timestamp;
  /** What the broker's file gave, if the user has corrected it since. */
  original?: BrokerValues;
}

/** The parts of a trade that the user can change. */
export type BrokerValues = Pick<Trade, 'side' | 'units' | 'priceEach' | 'totalHome' | 'date' | 'reference'>;

/** A trade that can stand by itself, with the details of its stock. */
export interface TradeVersion {
  trade: Trade;
  instrument: Instrument;
}

export type MovementKind = 'money-in' | 'money-out' | 'dividend' | 'other';

/** Cash that came into or left the portfolio for any reason except a trade. */
export interface Movement {
  id: string;
  kind: MovementKind;
  /** In the home currency. Above zero adds to cash, below zero takes from it. */
  amount: number;
  date: IsoDate;
  note: string | null;
  /** The broker's reference. Not always unique, so compare the amount too. */
  reference: string | null;
  source: EntrySource;
  enteredAt: Timestamp;
}

/**
 * One old unit became `newUnits` ÷ `oldUnits`: 10 and 1 for a 10-for-1 split, 1 and 10 for a reverse split.
 * It is a fact about the stock, so it stays even when the stock is sold or its trades are deleted.
 */
export interface StockSplit {
  id: string;
  instrumentId: string;
  /** The first day of trading in the new units, in New York for a US stock. */
  date: IsoDate;
  newUnits: number;
  oldUnits: number;
  enteredAt: Timestamp;
}

export interface CashEntry {
  id: string;
  /** The new balance in the home currency, not the change. */
  balance: number;
  enteredAt: Timestamp;
  note: string | null;
}

export interface TypedPrice {
  price: number;
  enteredAt: Timestamp;
}

/** Something the user owns and values by hand, such as a car. It has no price feed, and never counts in the portfolio or its profit. */
export interface Asset {
  id: string;
  name: string;
  enteredAt: Timestamp;
}

/** What one asset was worth on a date. The latest holds until the next. */
export interface Valuation {
  id: string;
  assetId: string;
  date: IsoDate;
  /** In the home currency. Zero or more. */
  value: number;
  /** Such as where the figure came from. */
  comment: string | null;
  enteredAt: Timestamp;
}

/** Everything the user has entered. This is what a backup holds. */
export interface Portfolio {
  instruments: Record<string, Instrument>;
  trades: Trade[];
  cashEntries: CashEntry[];
  movements: Movement[];
  splits: StockSplit[];
  assets: Asset[];
  /** Those of a deleted asset stay, out of every total, so that the asset can come back whole. Read them with `valuationsOf`. */
  valuations: Valuation[];
  /** Asset ids, in the order the user chose. One that isn't here comes after those that are. */
  assetOrder: string[];
  /** Instrument ids, in the order the user chose. */
  watchlist: string[];
  typedPrices: Record<string, TypedPrice>;
  /** The names a broker's files use, and the instrument id the user chose for each. */
  brokerNames: Record<string, string>;
  /** The last day the broker's cash file covers. Null until one is loaded. */
  cashFileOn: IsoDate | null;
  /** Trades from the broker's files that the user deleted, as the file gave them, by trade id. So they can be put back. */
  removedTrades: Record<string, TradeVersion>;
  changes: ChangeLog;
}

/** When things last changed. Needed to merge the copies on two devices. */
export interface ChangeLog {
  /** By trade id. */
  trades: Record<string, Timestamp>;
  /** Trades deleted here, by id. Without this, another device would bring them back. */
  deletedTrades: Record<string, Timestamp>;
  /** The same two for movements, splits, assets and valuations. */
  movements: Record<string, Timestamp>;
  deletedMovements: Record<string, Timestamp>;
  splits: Record<string, Timestamp>;
  deletedSplits: Record<string, Timestamp>;
  assets: Record<string, Timestamp>;
  deletedAssets: Record<string, Timestamp>;
  valuations: Record<string, Timestamp>;
  deletedValuations: Record<string, Timestamp>;
  assetOrder: Timestamp | null;
  watchlist: Timestamp | null;
}

export type MarketSession = 'pre-market' | 'regular' | 'after-hours' | 'overnight' | 'closed';

/** The latest price of an instrument, in the same shape whichever provider it came from. */
export interface Quote {
  /** The latest regular-session price. Used for every total. */
  price: number;
  time: Timestamp;
  previousClose: number | null;
  /** `delayed` prices are shown with a warning. */
  delivery: 'live' | 'delayed' | 'typed';
  /** The latest trade outside the regular session, if newer than `price`. Never used in totals. */
  extended: { price: number; time: Timestamp; session: MarketSession } | null;
}

export interface DailyClose {
  date: IsoDate;
  close: number;
  /** Units traded that day. Null where the provider has none, and missing where nobody has asked yet. */
  volume?: number | null;
  /** The rest of the day's prices, where the provider gives them. Kept for candlestick charts. */
  open?: number;
  high?: number;
  low?: number;
}

/** Closing prices, oldest first. */
export interface DailySeries {
  currency: CurrencyCode;
  closes: DailyClose[];
}

/** Prices during the day: the last few hours a minute apart, or five days five minutes apart, which 1D is cut from too. */
export type IntradaySpan = 'hours' | 5;

export interface PricePoint {
  time: Timestamp;
  price: number;
  /** Units traded since the point before, where known. */
  volume?: number;
}
