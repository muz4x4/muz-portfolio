import {
  backupFileName, createLock, isSameLock, openBackup, openBackupWithLock, readEnvelope, sealBackup, shareOrDownload, suggestPassphrase, tidyPassphrase, type BackupContents, type BackupLock, type ShareOutcome,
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
  /** Four random words, chosen on this device and not saved. */
  suggestPassphrase(): Promise<string>;
  setPassphrase(passphrase: string): Promise<void>;
  /** Encrypts the data ahead of time, so `share` can run straight from a tap. */
  prepare(portfolio: PortfolioStore): Promise<PreparedBackup>;
  share(prepared: PreparedBackup): Promise<ShareOutcome>;
  /** Decrypts and fully checks a backup without changing anything. */
  open(text: string, passphrase: string): Promise<OpenedBackup>;
  /** The same with this device's passphrase. Null if the backup was locked with another. */
  openHere(text: string): Promise<OpenedBackup | null>;
  restore(portfolio: PortfolioStore, opened: OpenedBackup, everywhere?: boolean): Promise<void>;
  /** For the sync, which shares one passphrase between devices. */
  lock(): BackupLock | null;
  useLock(lock: BackupLock): Promise<void>;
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
    suggestPassphrase,
    setPassphrase: async (passphrase) => keepLock(await createLock(tidyPassphrase(passphrase))),
    async prepare(store) {
      if (!lock) throw new Error('Choose a backup passphrase first.');
      const madeAt = Date.now();
      const text = await sealBackup({ portfolio: store.get().portfolio, createdAt: madeAt, appVersion }, lock);
      return { fileName: backupFileName(madeAt), text, madeAt };
    },
    share: ({ fileName, text }) => shareOrDownload(fileName, text),
    async open(text, passphrase) {
      const tidy = tidyPassphrase(passphrase);
      try {
        return await openBackup(text, tidy);
      } catch (error) {
        // Before 0.4.0 a passphrase was kept exactly as typed, stray spaces included.
        if (tidy === passphrase) throw error;
        return openBackup(text, passphrase);
      }
    },
    openHere: async (text) => (lock && isSameLock(readEnvelope(text), lock) ? openBackupWithLock(text, lock) : null),
    async restore(store, opened, everywhere) {
      const problem = await store.restore(opened.portfolio, everywhere);
      if (problem) throw new Error(problem);
      if (!lock) await keepLock(opened.lock);
    },
    lock: () => lock ?? null,
    useLock: keepLock,
  };
}
