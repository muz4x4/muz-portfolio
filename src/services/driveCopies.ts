import {
  DriveError, fingerprint, isSameLock, openSyncFile, readEnvelope, sealSyncFile, toBase64, type BackupLock, type DriveFile, type GoogleDrive, type SyncContents,
} from '../backup';
import type { Timestamp } from '../domain';
import { NewerVersionError, StuckSaveError, UnreadableDataError, type DriveRecord } from '../storage';
import type { ChoiceStore } from './choices';
import type { DriveEdits } from './driveEdits';
import type { DriveFolder } from './driveFolder';
import type { DriveState, DriveStatus } from './driveState';
import type { PortfolioStore } from './portfolioStore';

/** Each device has one file in Drive, which only it writes. This sends this device's and merges in the others'. */
export interface DriveCopies {
  /** Whether Drive has everything on this device, as far as this device knows. */
  isAllSent(): Promise<boolean>;
  mergeOthers(files: readonly DriveFile[]): Promise<string | null>;
  /** Does nothing if Drive already has it. */
  sendMine(files: readonly DriveFile[]): Promise<void>;
  forget(): void;
}

interface Parts {
  drive: GoogleDrive;
  folder: DriveFolder;
  portfolio: PortfolioStore;
  choices: ChoiceStore;
  record(): DriveRecord;
  keepRecord(change: Partial<DriveRecord>): Promise<void>;
  status(): DriveStatus;
  say(change: Partial<DriveState>): void;
  needLock(): BackupLock;
  takeIn: DriveEdits['takeIn'];
  now(): Timestamp;
  appVersion: string;
}

export const othersIn = (files: readonly DriveFile[], ownId: string) => files.filter(({ role, deviceId }) => role === 'device' && deviceId !== ownId);

export function createDriveCopies({ drive, folder, portfolio, choices, record, keepRecord, status, say, needLock, takeIn, now, appVersion }: Parts): DriveCopies {
  /** Made since the app opened, so perhaps too new for a list of files made a moment ago. */
  let ownFileId: string | null = null;

  /** Files locked with an older passphrase, such as one left by a device that is no longer used. Read again only if they or the passphrase change. */
  const passedOver = new Map<string, string>();

  /** Gives a problem with one device's file in words, once every other file has been merged. */
  async function mergeOthers(files: readonly DriveFile[]): Promise<string | null> {
    let problem: string | null = null;
    let isTooOld = false;
    const lock = needLock();
    // The version before this one may have left out what it didn't know, such as a new choice, and those devices may send nothing new.
    if (record().mergedWith !== appVersion) await keepRecord({ merged: {}, mergedWith: appVersion });
    for (const file of othersIn(files, record().deviceId)) {
      if (record().merged[file.id] === file.checksum || passedOver.get(file.id) === `${file.checksum} ${toBase64(lock.salt)}`) continue;
      // It is read again each time, in case that device goes back, and the message mustn't flicker.
      if (status() !== 'old-version') say({ status: 'syncing' });
      try {
        const envelope = readEnvelope(await drive.read(file.id));
        if (!isSameLock(envelope, lock)) {
          // The device with the older passphrase is the one to be asked.
          if (envelope.lockMadeAt >= (lock.madeAt ?? 0)) return 'needs-passphrase';
          passedOver.set(file.id, `${file.checksum} ${toBase64(lock.salt)}`);
          continue;
        }
        const copy = await openSyncFile(envelope, lock);
        const refused = await takeIn(() => portfolio.merge(copy, copy.backedUpAt));
        if (refused) return refused;
        if (copy.choices) await choices.merge(copy.choices);
        await keepRecord({ merged: { ...record().merged, [file.id]: file.checksum } });
      } catch (error) {
        if (error instanceof DriveError || error instanceof StuckSaveError) throw error;
        // The other devices can still read this one's copy, so only their changes wait.
        if (error instanceof NewerVersionError) isTooOld = true;
        else problem = error instanceof UnreadableDataError ? error.message : 'The copy from your other device can’t be read. Open the app on that device, so it can send it again.';
      }
    }
    return isTooOld ? 'old-version' : problem;
  }

  async function whatToSend(lock: BackupLock) {
    const { portfolio: data, sync: syncRecord, backup } = portfolio.get();
    const backedUpAt = backup.firstUnsavedChangeAt === null ? backup.lastBackupAt : null;
    const chosen = choices.records();
    const print = await fingerprint(JSON.stringify([data, syncRecord, chosen, backedUpAt, toBase64(lock.salt)]));
    return { data, syncRecord, backedUpAt, chosen, print };
  }

  async function sendMine(files: readonly DriveFile[]): Promise<void> {
    const lock = needLock();
    const { data, syncRecord, backedUpAt, chosen, print } = await whatToSend(lock);
    const [mine, ...extra] = files.filter(({ role, deviceId }) => role === 'device' && deviceId === record().deviceId);
    if (mine && record().sent?.fingerprint === print && record().sent?.checksum === mine.checksum) return;

    if (!mine) ownFileId = await folder.stillThere(ownFileId);
    if (!mine && ownFileId && record().sent?.fingerprint === print) return;

    say({ status: 'saving' });
    const contents: SyncContents = { portfolio: data, choices: chosen, sync: syncRecord, backedUpAt, createdAt: now(), appVersion };
    const text = await sealSyncFile(contents, lock);
    const known = mine?.id ?? ownFileId;
    const saved = known
      ? await drive.replace(known, text)
      : await drive.create({ name: `Sync ${record().deviceId.slice(0, 8)}.backup`, role: 'device', deviceId: record().deviceId, text }, await folder.idIn(files));
    ownFileId = saved.id;
    await keepRecord({ sent: { fingerprint: print, checksum: saved.checksum } });
    for (const { id } of extra) await drive.bin(id);
  }

  return {
    async isAllSent() {
      const { print } = await whatToSend(needLock());
      return record().sent?.fingerprint === print;
    },
    mergeOthers,
    sendMine,
    forget() {
      ownFileId = null;
    },
  };
}
