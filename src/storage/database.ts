import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { BackupRecord, CurrencyCode, DailySeries, IsoDate, PricePoint, Timestamp } from '../domain';

/**
 * At the app's first address, muz4x4.github.io, all of Muz's apps share one browser storage area.
 * This name must stay unique to this app, and nothing may clear storage broadly.
 */
const DATABASE_NAME = 'muz-portfolio';
const DATABASE_VERSION = 1;

export interface SavedPortfolio {
  format: number;
  /** Goes up by one on every save, so two open copies of the app can't overwrite each other. */
  revision: number;
  portfolio: unknown;
  backup: BackupRecord;
  /** Missing until version 0.2.0 has saved something. Its trades are in the same format as the portfolio's. */
  sync?: unknown;
}

export interface SavedSeries {
  series: DailySeries;
  /** The day it was last downloaded. */
  checkedOn: IsoDate;
}

export interface SavedSamples {
  points: PricePoint[];
  savedAt: Timestamp;
}

export interface SavedIntraday {
  currency: CurrencyCode;
  points: PricePoint[];
  /** When it was downloaded. Missing from what versions before 0.16.0 saved. */
  savedAt?: Timestamp;
}

interface PortfolioDatabase extends DBSchema {
  /**
   * `format-1` and so on hold the data as it was before each upgrade, in case a new version must be undone.
   * `unreadable-1` and so on, by revision, hold data the app couldn't read, once a good copy has taken its place.
   */
  portfolio: { key: 'current' | `format-${number}` | `unreadable-${number}`; value: SavedPortfolio };
  /** Settings and secrets, such as price keys. settingsStore.ts says what may leave the device. */
  settings: { key: string; value: unknown };
  /** Downloaded price history. Can always be downloaded again. */
  dailySeries: { key: string; value: SavedSeries };
  samples: { key: string; value: SavedSamples };
  /** The last prices downloaded within the day, shown at once while newer ones load. Can always be downloaded again. */
  intraday: { key: string; value: SavedIntraday };
}

export type Database = IDBPDatabase<PortfolioDatabase>;

export async function openDatabase(name = DATABASE_NAME): Promise<Database> {
  const database = await openDB<PortfolioDatabase>(name, DATABASE_VERSION, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('portfolio');
        db.createObjectStore('settings');
        db.createObjectStore('dailySeries');
        db.createObjectStore('samples');
        db.createObjectStore('intraday');
      }
    },
    // Another copy of the app needs a newer database, so let go of this one.
    blocking: (_current, _blocked, event) => (event.target as IDBDatabase).close(),
  });
  return database;
}
