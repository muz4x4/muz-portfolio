import type { AnalysisOptions, ChartOptions, PriceAlert, Quote, Range, Timestamp } from '../domain';
import type { Database } from './database';

/** Settings that belong to this device. None of them is ever put in a backup. */
export interface DeviceSettings {
  finnhubKey: string;
  twelveDataKey: string;
  /** The key made from the backup passphrase. The browser will not reveal it, only use it. */
  backupLock: { key: CryptoKey; salt: Uint8Array<ArrayBuffer>; iterations: number; madeAt?: Timestamp };
  googleSession: GoogleSession;
  drive: DriveRecord;
  /** The setup guide's step to return to, or `done`. */
  setupStep: number | 'done';
  hideAmounts: boolean;
  /** The time range last chosen, for Home and the charts. */
  range: Range;
  /** What the charts show. Any that a later version adds are missing here until chosen. */
  chartOptions: Partial<ChartOptions>;
  /** The same for the full-screen analysis chart. */
  analysisOptions: Partial<AnalysisOptions>;
  /** Prices the user wants to hear about. */
  priceAlerts: readonly PriceAlert[];
  /** The last prices seen, so the app opens offline with something to show. */
  lastQuotes: [instrumentId: string, quote: Quote][];
  lastRates: [currency: string, latest: { rate: number; time: Timestamp }][];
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
  lastSyncedAt: Timestamp | null;
}

export interface SettingsStore {
  get<K extends keyof DeviceSettings>(name: K): Promise<DeviceSettings[K] | undefined>;
  set<K extends keyof DeviceSettings>(name: K, value: DeviceSettings[K]): Promise<void>;
  remove(name: keyof DeviceSettings): Promise<void>;
}

export function createSettingsStore(database: Database): SettingsStore {
  return {
    get: async <K extends keyof DeviceSettings>(name: K) =>
      (await database.get('settings', name)) as DeviceSettings[K] | undefined,
    set: async (name, value) => {
      await database.put('settings', value, name);
    },
    remove: (name) => database.delete('settings', name),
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
