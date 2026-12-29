import {
  attachHistory, backupFileName, createLock, isSameLock, openAttachedHistory, openBackup, openBackupWithLock, readEnvelope, sealBackup, sealHistory, shareOrDownload, toBase64, suggestPassphrase, tidyPassphrase, type BackupContents, type BackupLock, type ShareOutcome,
} from '../backup';
import type { Timestamp } from '../domain';
import type { SavedHistory, SettingsStore } from '../storage';
import type { ChoiceStore } from './choices';
import type { PortfolioStore } from './portfolioStore';
import type { SharedHistory } from './sharedHistory';
import { createStore, type Store } from './store';

export interface PreparedBackup {
  fileName: string;
  text: string;
  madeAt: Timestamp;
}

/** Backups in Google Drive hold no price history, because it has a file of its own there. */
export type OpenedBackup = BackupContents & { lock: BackupLock; history: SavedHistory | null };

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

export async function createBackups(settings: SettingsStore, appVersion: string, choices: ChoiceStore, shared: SharedHistory): Promise<Backups> {
  let lock = await settings.get('backupLock');
  const hasPassphrase = createStore(lock !== undefined);

  async function keepLock(next: BackupLock): Promise<void> {
    await settings.set('backupLock', next);
    lock = next;
    hasPassphrase.set(true);
  }

  /** Compressing years of prices takes a moment, so it is done again only when they have changed. */
  let sealed: { from: string; text: string } | null = null;

  async function withHistory(text: string, by: BackupLock): Promise<string> {
    const dates = await shared.dates();
    if (Object.keys(dates).length === 0) return text;
    const from = JSON.stringify([dates, toBase64(by.salt)]);
    if (sealed?.from !== from) sealed = { from, text: await sealHistory(await shared.all(), by) };
    return attachHistory(text, sealed.text);
  }

  async function openWith(text: string, opened: Omit<OpenedBackup, 'history'>): Promise<OpenedBackup> {
    return { ...opened, history: await openAttachedHistory(text, opened.lock) };
  }

  return {
    hasPassphrase,
    suggestPassphrase,
    setPassphrase: async (passphrase) => keepLock(await createLock(tidyPassphrase(passphrase))),
    async prepare(store) {
      if (!lock) throw new Error('Choose a backup passphrase first.');
      const madeAt = Date.now();
      const text = await sealBackup({ portfolio: store.get().portfolio, choices: choices.records(), createdAt: madeAt, appVersion }, lock);
      // Prices can be downloaded again, so trouble with them never stops a backup.
      return { fileName: backupFileName(madeAt), text: await withHistory(text, lock).catch(() => text), madeAt };
    },
    share: ({ fileName, text }) => shareOrDownload(fileName, text),
    async open(text, passphrase) {
      const tidy = tidyPassphrase(passphrase);
      try {
        return await openWith(text, await openBackup(text, tidy));
      } catch (error) {
        // Before 0.4.0 a passphrase was kept exactly as typed, stray spaces included.
        if (tidy === passphrase) throw error;
        return openWith(text, await openBackup(text, passphrase));
      }
    },
    openHere: async (text) => (lock && isSameLock(readEnvelope(text), lock) ? openWith(text, await openBackupWithLock(text, lock)) : null),
    async restore(store, opened, everywhere) {
      // Before the stocks appear, so that nothing here is downloaded again.
      if (opened.history) await shared.take(opened.history).catch(() => undefined);
      const problem = await store.restore(opened.portfolio, everywhere);
      if (problem) throw new Error(problem);
      if (opened.choices) await choices.restore(opened.choices);
      if (!lock) await keepLock(opened.lock);
    },
    lock: () => lock ?? null,
    useLock: keepLock,
  };
}
