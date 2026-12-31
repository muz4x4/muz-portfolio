import { openHistory, readEnvelope, sealHistory, toBase64, type BackupLock, type DriveFile, type GoogleDrive } from '../backup';
import type { IsoDate, Timestamp } from '../domain';
import { createSaveLimit, type DriveRecord, type SavedHistory } from '../storage';
import type { DriveFolder } from './driveFolder';
import type { SharedHistory } from './sharedHistory';

/** Price history is megabytes, so a failed transfer isn't tried again at once. */
const RETRY_AFTER = 30 * 60_000;

/**
 * Shares the daily prices through one more file, so a new device can draw its charts at once.
 * It is large and can be downloaded again, so it goes after everything else, only when a day's
 * new prices are in, and never shows as a sync problem.
 */
export interface DriveHistory {
  share(files: readonly DriveFile[], needLock: () => BackupLock): Promise<void>;
  take(files: readonly DriveFile[], lock: BackupLock): Promise<void>;
  isSharing(): boolean;
  forget(): void;
}

interface Parts {
  drive: GoogleDrive;
  folder: DriveFolder;
  history: SharedHistory;
  /** What this device last knew of the shared file. */
  record(): DriveRecord['history'];
  keepRecord(record: NonNullable<DriveRecord['history']>): Promise<void>;
  now(): Timestamp;
}

export function createDriveHistory({ drive, folder, history, record, keepRecord, now }: Parts): DriveHistory {
  let fileId: string | null = null;
  let isSharing = false;
  let waitsUntil = 0;
  /** A file that couldn't be opened, so it isn't downloaded again just to fail. */
  let unreadable: string | null = null;
  /** The device's storage may never answer, and an update waits for this to end. */
  const limit = createSaveLimit();

  async function take(files: readonly DriveFile[], lock: BackupLock): Promise<void> {
    const [file] = filesIn(files);
    if (!file || file.checksum === record()?.checksum || file.checksum === unreadable) return;
    const text = await drive.read(file.id, file.size);
    try {
      const shared = await openHistory(readEnvelope(text), lock);
      await limit(() => history.take(shared));
      await keep(file.checksum, shared, lock);
    } catch {
      // Damaged, or locked with an older passphrase. This device's own prices replace it.
      unreadable = file.checksum;
    }
  }

  async function send(files: readonly DriveFile[], lock: BackupLock): Promise<void> {
    const [file, ...extra] = filesIn(files);
    if (!file) fileId = await folder.stillThere(fileId);
    const id = file?.id ?? fileId;
    const isKnown = id !== null && (!file || record()?.checksum === file.checksum) && record()?.salt === toBase64(lock.salt);
    const there = isKnown ? (record()?.dates ?? {}) : {};
    const here = await limit(history.dates);
    const isMissing = Object.keys(here).some((series) => !(series in there));
    if (history.isSettled() && (isMissing || newest(here) > newest(there))) {
      const all = await limit(history.all);
      const text = await sealHistory(all, lock);
      const saved = id ? await drive.replace(id, text) : await drive.create({ name: 'Price history', role: 'history', text }, await folder.idIn(files));
      fileId = saved.id;
      await keep(saved.checksum, all, lock);
    }
    for (const each of extra) await drive.bin(each.id);
  }

  async function keep(checksum: string, shared: SavedHistory, lock: BackupLock): Promise<void> {
    const dates = Object.fromEntries(Object.entries(shared).map(([id, { checkedOn }]) => [id, checkedOn]));
    await keepRecord({ checksum, dates, salt: toBase64(lock.salt) });
  }

  return {
    take,
    isSharing: () => isSharing,
    async share(files, needLock) {
      if (isSharing || now() < waitsUntil) return;
      isSharing = true;
      try {
        await take(files, needLock());
        await send(files, needLock());
      } catch {
        waitsUntil = now() + RETRY_AFTER;
      } finally {
        isSharing = false;
      }
    },
    forget() {
      fileId = null;
    },
  };
}

function filesIn(files: readonly DriveFile[]): DriveFile[] {
  return files.filter(({ role }) => role === 'history').sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
}

function newest(dates: Record<string, IsoDate>): string {
  return Object.values(dates).reduce((latest, date) => (date > latest ? date : latest), '');
}
