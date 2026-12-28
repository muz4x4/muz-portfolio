import type { Timestamp } from './types';

const DAY = 86_400_000;
export const OVERDUE_AFTER = 3 * DAY;

export interface BackupRecord {
  lastBackupAt: Timestamp | null;
  /** The oldest change that no backup holds. */
  firstUnsavedChangeAt: Timestamp | null;
  lastChangeAt: Timestamp | null;
  remindAfter: Timestamp | null;
}

export type BackupStatus = 'backed-up' | 'due' | 'overdue';

export const NEVER_CHANGED: BackupRecord = {
  lastBackupAt: null,
  firstUnsavedChangeAt: null,
  lastChangeAt: null,
  remindAfter: null,
};

export function backupStatus(record: BackupRecord, now: Timestamp): BackupStatus {
  if (record.firstUnsavedChangeAt === null) return 'backed-up';
  return now - record.firstUnsavedChangeAt >= OVERDUE_AFTER ? 'overdue' : 'due';
}

export function recordChange(record: BackupRecord, now: Timestamp): BackupRecord {
  return { ...record, firstUnsavedChangeAt: record.firstUnsavedChangeAt ?? now, lastChangeAt: now };
}

/** `madeAt` is when the backup was prepared, which can be a while before the user confirms it saved. */
export function recordBackup(record: BackupRecord, madeAt: Timestamp, now: Timestamp): BackupRecord {
  const changedSince = record.lastChangeAt !== null && record.lastChangeAt > madeAt;
  return {
    ...record,
    lastBackupAt: now,
    firstUnsavedChangeAt: changedSince ? record.lastChangeAt : null,
    remindAfter: null,
  };
}

/** Another device made a backup of exactly this data. */
export function recordBackupElsewhere(record: BackupRecord, madeAt: Timestamp): BackupRecord {
  return { ...record, lastBackupAt: Math.max(record.lastBackupAt ?? 0, madeAt), firstUnsavedChangeAt: null, remindAfter: null };
}

export function shouldRemind(record: BackupRecord, now: Timestamp): boolean {
  return backupStatus(record, now) === 'overdue' && now >= (record.remindAfter ?? 0);
}

export function snoozeReminder(record: BackupRecord, now: Timestamp): BackupRecord {
  return { ...record, remindAfter: now + DAY };
}
