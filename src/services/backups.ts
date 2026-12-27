import {
  backupFileName, createLock, openBackup, sealBackup, shareOrDownload, type BackupContents, type BackupLock, type ShareOutcome,
} from '../backup';
import type { Timestamp } from '../domain';
import type { SettingsStore } from '../storage';
import type { PortfolioStore } from './portfolioStore';
import { createStore, type Store } from './store';

export interface PreparedBackup {
  fileName: string;
  text: string;
  madeAt: Timestamp;
}

export type OpenedBackup = BackupContents & { lock: BackupLock };

export interface Backups {
  hasPassphrase: Store<boolean>;
  setPassphrase(passphrase: string): Promise<void>;
  /** Encrypts the data ahead of time, so `share` can run straight from a tap. */
  prepare(portfolio: PortfolioStore): Promise<PreparedBackup>;
  share(prepared: PreparedBackup): Promise<ShareOutcome>;
  /** Decrypts and fully checks a backup without changing anything. */
  open(text: string, passphrase: string): Promise<OpenedBackup>;
  restore(portfolio: PortfolioStore, opened: OpenedBackup): Promise<void>;
}

export async function createBackups(settings: SettingsStore, appVersion: string): Promise<Backups> {
  let lock = await settings.get('backupLock');
  const hasPassphrase = createStore(lock !== undefined);

  async function keepLock(next: BackupLock): Promise<void> {
    await settings.set('backupLock', next);
    lock = next;
    hasPassphrase.set(true);
  }

  return {
    hasPassphrase,
    setPassphrase: async (passphrase) => keepLock(await createLock(passphrase)),
    async prepare(store) {
      if (!lock) throw new Error('Choose a backup passphrase first.');
      const madeAt = Date.now();
      const text = await sealBackup({ portfolio: store.get().portfolio, createdAt: madeAt, appVersion }, lock);
      return { fileName: backupFileName(madeAt), text, madeAt };
    },
    share: ({ fileName, text }) => shareOrDownload(fileName, text),
    open: openBackup,
    async restore(store, opened) {
      const problem = await store.restore(opened.portfolio);
      if (problem) throw new Error(problem);
      if (!lock) await keepLock(opened.lock);
    },
  };
}
