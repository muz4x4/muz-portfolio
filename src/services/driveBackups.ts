import { backupFileName, sealBackup, type BackupLock, type DriveFile, type GoogleDrive } from '../backup';
import { localDate, type Timestamp } from '../domain';
import type { ChoiceStore } from './choices';
import type { DriveEdits } from './driveEdits';
import type { DriveFolder } from './driveFolder';
import { ignoreStep, type OnStep } from './driveState';
import type { PortfolioStore } from './portfolioStore';

const KEPT_BACKUPS = 7;
/** Waits for a run of changes to end, so one backup holds them all. */
const BACK_UP_AFTER = 20_000;
/** The device that made a change backs it up. The others step in only if it hasn't. */
const BACK_UP_FOR_OTHERS_AFTER = 10 * 60_000;

/** The dated backups in Drive, apart from the copies that keep devices in step. */
export interface DriveBackups {
  isDue(): boolean;
  make(files: readonly DriveFile[], isAutomatic: boolean, onStep?: OnStep): Promise<void>;
}

interface Parts extends DriveEdits {
  drive: GoogleDrive;
  folder: DriveFolder;
  portfolio: PortfolioStore;
  choices: ChoiceStore;
  needLock(): BackupLock;
  now(): Timestamp;
  appVersion: string;
}

export function createDriveBackups({ drive, folder, portfolio, choices, needLock, lastHereAt, takeIn, now, appVersion }: Parts): DriveBackups {
  function isDue(): boolean {
    const { firstUnsavedChangeAt, lastChangeAt } = portfolio.get().backup;
    if (firstUnsavedChangeAt === null) return false;
    const wait = lastHereAt() >= (lastChangeAt ?? 0) ? BACK_UP_AFTER : BACK_UP_FOR_OTHERS_AFTER;
    return now() - (lastChangeAt ?? 0) >= wait;
  }

  /** A day's later automatic backup takes the place of its earlier one, so seven always reach back seven days of changes. */
  async function make(files: readonly DriveFile[], isAutomatic: boolean, onStep: OnStep = ignoreStep): Promise<void> {
    onStep('Locking your data with your passphrase…', 0.3);
    const madeAt = now();
    const text = await sealBackup({ portfolio: portfolio.get().portfolio, choices: choices.records(), createdAt: madeAt, appVersion }, needLock());
    onStep('Sending it to Google Drive…', 0.45);
    const made = await drive.create({ name: backupFileName(madeAt), role: 'backup', isAutomatic, text }, await folder.idIn(files));
    const refused = await takeIn(() => portfolio.confirmBackup(madeAt));
    if (refused) throw new Error(refused);

    onStep('Tidying up old backups…', 0.75);
    // Nothing old goes until the new one is safely there.
    const before = files.filter((file) => file.role === 'backup' && file.id !== made.id).sort((a, b) => b.createdAt - a.createdAt);
    const replaced = isAutomatic ? before.filter((file) => file.isAutomatic && localDate(file.createdAt) === localDate(madeAt)) : [];
    const tooMany = before.filter((file) => !replaced.includes(file)).slice(KEPT_BACKUPS - 1);
    for (const { id } of [...replaced, ...tooMany]) await drive.bin(id);
  }

  return { isDue, make };
}
