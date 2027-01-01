import type { AnalysisOptions, CashGoals, ChartOptions, ChoiceTimes, HoldingOrder, HoldingView, InsightsRow, IsoDate, Quote, SliderChoice, TickerPeriod, Timestamp } from '../domain';
import type { Database } from './database';
import { createSaveLimit } from './saveLimit';

/** Settings kept on this device. Only the choices are ever put in a backup or synced. */
export interface DeviceSettings {
  finnhubKey: string;
  twelveDataKey: string;
  modelingPrepKey: string;
  /** The key made from the backup passphrase. The browser will not reveal it, only use it. */
  backupLock: { key: CryptoKey; salt: Uint8Array<ArrayBuffer>; iterations: number; madeAt?: Timestamp };
  googleSession: GoogleSession;
  drive: DriveRecord;
  /** A backup that began and hasn't ended. Missing when there is none. */
  unfinishedBackup: UnfinishedBackup;
  /** The setup guide's step to return to, or `done`. */
  setupStep: number | 'done';
  /** The step the user left the guide on, so Home can offer to finish it, or `finished`. Missing during the first run, and before 0.14.2. */
  setupLeftAt: number | 'finished';
  hideAmounts: boolean;
  /** Whether Home shows the profit split under the total. */
  showProfitSplit: boolean;
  /** Whether a stock's own screen shows the parts of its profit. Missing before 0.41.0. */
  showStockProfit: boolean;
  /** Lists on Home that the user has folded away. */
  foldedLists: readonly HomeList[];
  /** What the user has switched off in a stock's list of transactions. Missing before 0.43.0. */
  hiddenTransactions: readonly TransactionKind[];
  /** Whether Home's shares show the price on the top line. Only read, for a choice made before 0.40.0. */
  showPriceFirst: boolean;
  /** What each of Home's shares shows. Missing before 0.40.0. */
  holdingView: HoldingView;
  /** The order of Home's shares. Missing before 0.35.0. */
  holdingOrder: HoldingOrder;
  /** Splits the app asked about that the user said never happened, such as `stock:DEMO1 10:1`. */
  declinedSplits: readonly string[];
  /** When the user last put off signing in to Google again. */
  signInPutOffAt: Timestamp;
  /** How many times the user has been told where the list of changes is. */
  undoHints: number;
  /** The period last chosen for each ticker on the ticker display, by instrument id. */
  tickerPeriods: Readonly<Record<string, TickerPeriod>>;
  /** The choices (domain/choices.ts): what the charts show. Any that a later version adds are missing here until chosen. */
  chartOptions: Partial<ChartOptions>;
  /** The same for the full-screen analysis chart. */
  analysisOptions: Partial<AnalysisOptions>;
  /** Fingerprints of the broker accounts whose statements the user has agreed to load. */
  statementAccounts: readonly string[];
  statementInbox: { isAutomatic: boolean; done: readonly string[] };
  sharesSummary: boolean;
  showsInsights: boolean;
  insightsTask: string;
  insightsTimes: readonly string[] | null;
  /** How much cash the user likes to keep. Missing before 0.27.0. */
  cashGoals: CashGoals | null;
  /** The amount last chosen on Cash and shares. Missing before 0.36.0, and not a choice that syncs until 0.38.0. */
  plannedAmount: SliderChoice | null;
  /** The newest market summary and looks at the trends, as they came, so they open offline. `trends` is missing before 0.29.0. `readKey` is the last one the user opened, and `askedAt` when they went to ask for a new one that hasn't come. */
  insights: { row: InsightsRow | null; trends?: readonly InsightsRow[]; readKey: string | null; askedAt?: Timestamp | null };
  /** When each of those last changed, for merging. Missing before 0.6.6. */
  choiceTimes: ChoiceTimes;
  /** The last prices seen, so the app opens offline with something to show. */
  lastQuotes: [instrumentId: string, quote: Quote][];
  lastRates: [currency: string, latest: { rate: number; time: Timestamp }][];
}

export interface UnfinishedBackup {
  to: 'drive' | 'file';
  /** Changes after this moment aren't in it. */
  madeAt: Timestamp;
}

/** Google's sign-in pass. It lasts about an hour and reaches only files this app made. */
export interface GoogleSession {
  token: string;
  expiresAt: Timestamp;
  /** So a renewal asks for the same account. Null until known. */
  email: string | null;
  /** Google has said that only the user can renew it. */
  mustAsk: boolean;
  /** When the app last went to Google to renew it by itself. */
  renewedAt: Timestamp;
}

/** This device's side of the sync. Present once Google Drive is connected. */
export interface DriveRecord {
  /** Names this device's own file in Drive. Random, and says nothing about the device or its owner. */
  deviceId: string;
  /** False until this device shares a passphrase with the others. */
  hasJoined: boolean;
  /** A fingerprint of what was last sent, and the checksum Drive gave it. */
  sent: { fingerprint: string; checksum: string } | null;
  /** The checksum of each other device's file when it was last merged, by file id. */
  merged: Record<string, string>;
  /** The version of the app that merged them. Missing before 0.20.0. */
  mergedWith?: string;
  lastSyncedAt: Timestamp | null;
  /** The shared price history as last seen in Drive: the day each series in it was downloaded. Missing before 0.6.6. */
  history?: { checksum: string; dates: Record<string, IsoDate>; salt: string };
}

/** The lists on Home that start open and can be folded away. */
/** What a stock's list of transactions can leave out. A position entered as already held counts as a buy. */
export type TransactionKind = 'buy' | 'sell' | 'dividend';

export type HomeList = 'holdings' | 'watching' | 'assets' | 'indicators';

export interface SettingsStore {
  get<K extends keyof DeviceSettings>(name: K): Promise<DeviceSettings[K] | undefined>;
  set<K extends keyof DeviceSettings>(name: K, value: DeviceSettings[K]): Promise<void>;
  remove(name: keyof DeviceSettings): Promise<void>;
}

export function createSettingsStore(database: Database): SettingsStore {
  const limit = createSaveLimit();
  return {
    get: async <K extends keyof DeviceSettings>(name: K) =>
      (await database.get('settings', name)) as DeviceSettings[K] | undefined,
    set: async (name, value) => {
      await limit(() => database.put('settings', value, name));
    },
    remove: (name) => limit(() => database.delete('settings', name)),
  };
}

export function createMemorySettings(initial: Partial<DeviceSettings> = {}): SettingsStore {
  const values: Partial<DeviceSettings> = { ...initial };
  return {
    get: async (name) => values[name],
    set: async (name, value) => {
      values[name] = value;
    },
    remove: async (name) => {
      Reflect.deleteProperty(values, name);
    },
  };
}
