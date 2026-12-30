import type { AnalysisOptions, ChartOptions } from '../domain';
import type { Backups } from './backups';
import type { DeviceSettings } from './deviceSettings';
import type { DriveSync } from './driveState';
import type { InsightsFeed } from './insightsFeed';
import type { SharedSummary } from './sharedSummary';
import type { StatementLoader } from './statementLoader';
import type { Store } from './store';
import type { UnfinishedBackups } from './unfinishedBackup';
import type { Updates } from './updates';
import type { Workspace } from './workspace';
import type { Hold } from './resting';

export type KeyName = 'finnhub' | 'twelveData' | 'modelingPrep';

/** Everything the screens can use. */
export interface AppServices extends DeviceSettings {
  workspace: Store<Workspace>;
  /** Why the saved data couldn't be read, until a good copy has taken its place. No other screen may open meanwhile. */
  damage: Store<string | null>;
  /** The user has their data back. */
  endRecovery(): void;
  enterDemo(): Promise<void>;
  leaveDemo(): Promise<void>;
  /** Starts the demo again from its first data. */
  resetDemo(): Promise<void>;
  keys: Store<Record<KeyName, boolean>>;
  /** Tries the key first and rejects if it doesn't work, so a bad key is never saved. */
  saveKey(name: KeyName, key: string): Promise<void>;
  removeKey(name: KeyName): Promise<void>;
  /** What every chart shows, chosen by the user. */
  chartOptions: Store<ChartOptions>;
  setChartOptions(options: ChartOptions): void;
  /** The same for the full-screen analysis chart. */
  analysisOptions: Store<AnalysisOptions>;
  setAnalysisOptions(options: AnalysisOptions): void;
  backups: Backups;
  unfinishedBackups: UnfinishedBackups;
  /** Always the user's own data, even while the demo is showing. */
  drive: DriveSync;
  /** The statement inbox. Always the user's own data too. */
  statements: StatementLoader;
  /** Market summaries the user's assistant writes. Theirs too, never the demo's. */
  insights: InsightsFeed;
  /** The summary an assistant may read. Always the user's own data too. */
  summary: SharedSummary;
  updates: Updates;
  /** What keeps the app from switching to a new version by itself right now. */
  whatHolds(): Hold | null;
  /** A choice, such as the range, is in use but couldn't be saved. */
  isSettingUnsaved: Store<boolean>;
  dismissUnsavedSetting(): void;
}
