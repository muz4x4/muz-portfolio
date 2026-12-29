import type { Asset, Movement, Portfolio, StockSplit, Timestamp, TradeVersion, Valuation } from './types';

type Times = Record<string, Timestamp>;

/** What merging needs to know beyond the portfolio itself. Kept on the device, and sent to the user's other devices. */
export interface SyncRecord {
  /** Times of the versions that today's version replaced. If one device's time is here, that version was already seen. */
  earlier: {
    trades: Record<string, Timestamp[]>;
    movements: Record<string, Timestamp[]>;
    splits: Record<string, Timestamp[]>;
    assets: Record<string, Timestamp[]>;
    valuations: Record<string, Timestamp[]>;
    assetOrder: Timestamp[];
    watchlist: Timestamp[];
    cashFile: Timestamp[];
  };
  /** Changes that the thing itself can't show, such as a cash balance that was undone. Times by id. */
  noted: { cash: Times; prices: Times; names: Times; cashFile: Timestamp | null };
  /** Two different changes to one thing, made on devices that had not seen each other's. The user picks. */
  clashes: Clash[];
  /** Sales that don't fit the other trades, such as the same shares sold on two devices. Never in a total. */
  setAside: SetAsideTrade[];
}

export interface SetAsideTrade extends TradeVersion {
  changedAt: Timestamp;
}

/** The later change is in use. `other` is the earlier one, or null if that was a deletion. */
interface RecordClash<Kind extends string, Contents> {
  kind: Kind;
  recordId: string;
  keptAt: Timestamp;
  otherAt: Timestamp;
  other: Contents | null;
}

/** Two balances, by cash entry id. Both are in the portfolio, and the later one is in use. */
export interface CashClash {
  kind: 'cash';
  keptId: string;
  otherId: string;
}

export type Clash =
  | RecordClash<'trade', TradeVersion> | RecordClash<'movement', Movement> | RecordClash<'split', StockSplit>
  | RecordClash<'asset', Asset> | RecordClash<'valuation', Valuation> | CashClash;

/** Everything two devices share. */
export interface UserData {
  portfolio: Portfolio;
  sync: SyncRecord;
}

export const EMPTY_SYNC_RECORD: SyncRecord = {
  earlier: { trades: {}, movements: {}, splits: {}, assets: {}, valuations: {}, assetOrder: [], watchlist: [], cashFile: [] },
  noted: { cash: {}, prices: {}, names: {}, cashFile: null },
  clashes: [],
  setAside: [],
};
